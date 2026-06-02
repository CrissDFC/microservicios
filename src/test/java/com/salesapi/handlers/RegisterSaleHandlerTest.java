package com.salesapi.handlers;

import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import net.jqwik.api.Arbitraries;
import net.jqwik.api.Arbitrary;
import net.jqwik.api.Combinators;
import net.jqwik.api.ForAll;
import net.jqwik.api.Provide;
import net.jqwik.api.Property;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.PutItemRequest;
import software.amazon.awssdk.services.dynamodb.model.PutItemResponse;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Consumer;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Unit tests for RegisterSaleHandler (non-relational model).
 * Validates: Requirements 9.1–9.7
 */
@ExtendWith(MockitoExtension.class)
class RegisterSaleHandlerTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final Pattern UUID_V4 = Pattern.compile(
            "^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$"
    );

    @Mock
    DynamoDbClient mockDynamoDbClient;

    private record SaleInput(String productId, int quantity, double unitPrice) {
        Map<String, Object> asMap() {
            return Map.of("productId", productId, "quantity", quantity, "unitPrice", unitPrice);
        }
    }

    private APIGatewayV2HTTPEvent eventWithBody(String body) {
        APIGatewayV2HTTPEvent event = new APIGatewayV2HTTPEvent();
        event.setBody(body);
        return event;
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> parseBody(String json) throws Exception {
        return MAPPER.readValue(json, Map.class);
    }

    @Provide
    Arbitrary<SaleInput> validSaleItems() {
        Arbitrary<String> productIds = Arbitraries.strings()
                .withCharRange('a', 'z')
                .ofMinLength(1)
                .ofMaxLength(24);
        Arbitrary<Integer> quantities = Arbitraries.integers().between(1, 9999);
        Arbitrary<Double> prices = Arbitraries.integers()
                .between(1, 999_999)
                .map(cents -> cents / 100.0);
        return Combinators.combine(productIds, quantities, prices).as(SaleInput::new);
    }

    @Provide
    Arbitrary<List<SaleInput>> validSaleCarts() {
        return validSaleItems().list().ofMinSize(1).ofMaxSize(10);
    }

    private String bodyFromItems(List<SaleInput> items) throws Exception {
        return MAPPER.writeValueAsString(Map.of(
                "items",
                items.stream().map(SaleInput::asMap).toList()
        ));
    }

    private double expectedTotal(List<SaleInput> items) {
        BigDecimal total = BigDecimal.ZERO;
        for (SaleInput item : items) {
            total = total.add(BigDecimal.valueOf(item.unitPrice())
                    .multiply(BigDecimal.valueOf(item.quantity()))
                    .setScale(2, RoundingMode.HALF_UP));
        }
        return total.setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    @SuppressWarnings("unchecked")
    private AtomicReference<PutItemRequest> capturePutItem(DynamoDbClient dynamoDbClient) {
        AtomicReference<PutItemRequest> captured = new AtomicReference<>();
        when(dynamoDbClient.putItem(any(Consumer.class))).thenAnswer(invocation -> {
            Consumer<PutItemRequest.Builder> consumer = invocation.getArgument(0);
            PutItemRequest.Builder builder = PutItemRequest.builder();
            consumer.accept(builder);
            captured.set(builder.build());
            return PutItemResponse.builder().build();
        });
        return captured;
    }

    // ── Valid single-item cart → HTTP 201 with full response ─────────────────

    @Test
    @SuppressWarnings("unchecked")
    void singleItem_returns201WithAllFields() throws Exception {
        when(mockDynamoDbClient.putItem(any(Consumer.class)))
                .thenReturn(PutItemResponse.builder().build());

        RegisterSaleHandler handler = new RegisterSaleHandler(mockDynamoDbClient);
        String body = """
                {"items":[{"productId":"prod-001","quantity":2,"unitPrice":10.00}]}
                """;
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithBody(body), null);

        assertEquals(201, response.getStatusCode());
        Map<String, Object> rb = parseBody(response.getBody());

        assertTrue(UUID_V4.matcher((String) rb.get("saleId")).matches(), "saleId must be UUID v4");
        assertNotNull(rb.get("createdAt"));
        assertNotNull(rb.get("totalPrice"));
        assertNotNull(rb.get("detail"));

        Map<String, Object> detail = (Map<String, Object>) rb.get("detail");
        List<Map<String, Object>> items = (List<Map<String, Object>>) detail.get("items");
        assertEquals(1, items.size());
        assertEquals("prod-001", items.get(0).get("productId"));
    }

    // ── Multi-item cart → totalPrice = sum of subtotals ──────────────────────

    @Test
    @SuppressWarnings("unchecked")
    void multiItem_totalPriceIsSumOfSubtotals() throws Exception {
        when(mockDynamoDbClient.putItem(any(Consumer.class)))
                .thenReturn(PutItemResponse.builder().build());

        RegisterSaleHandler handler = new RegisterSaleHandler(mockDynamoDbClient);
        // 3 * 1299.99 = 3899.97 ; 1 * 0.01 = 0.01 ; total = 3899.98
        String body = """
                {"items":[
                  {"productId":"p1","quantity":3,"unitPrice":1299.99},
                  {"productId":"p2","quantity":1,"unitPrice":0.01}
                ]}
                """;
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithBody(body), null);

        assertEquals(201, response.getStatusCode());
        Map<String, Object> rb = parseBody(response.getBody());
        double totalPrice = ((Number) rb.get("totalPrice")).doubleValue();
        assertEquals(3899.98, totalPrice, 0.001);
    }

    // ── createdAt is valid ISO 8601 ───────────────────────────────────────────

    @Test
    @SuppressWarnings("unchecked")
    void createdAt_isValidIso8601() throws Exception {
        when(mockDynamoDbClient.putItem(any(Consumer.class)))
                .thenReturn(PutItemResponse.builder().build());

        RegisterSaleHandler handler = new RegisterSaleHandler(mockDynamoDbClient);
        String body = """
                {"items":[{"productId":"p1","quantity":1,"unitPrice":9.99}]}
                """;
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithBody(body), null);

        assertEquals(201, response.getStatusCode());
        Map<String, Object> rb = parseBody(response.getBody());
        String createdAt = (String) rb.get("createdAt");
        assertDoesNotThrow(() -> Instant.parse(createdAt), "createdAt must be ISO 8601");
    }

    // ── Null body → HTTP 400 ─────────────────────────────────────────────────

    @Test
    void nullBody_returns400() throws Exception {
        RegisterSaleHandler handler = new RegisterSaleHandler(mockDynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithBody(null), null);

        assertEquals(400, response.getStatusCode());
        Map<String, Object> rb = parseBody(response.getBody());
        assertTrue(rb.get("error").toString().contains("body"), "error must mention body");
    }

    // ── Empty items array → HTTP 400 ─────────────────────────────────────────

    @Test
    void emptyItemsArray_returns400() throws Exception {
        RegisterSaleHandler handler = new RegisterSaleHandler(mockDynamoDbClient);
        String body = """
                {"items":[]}
                """;
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithBody(body), null);

        assertEquals(400, response.getStatusCode());
        Map<String, Object> rb = parseBody(response.getBody());
        assertTrue(rb.get("error").toString().contains("items"), "error must mention items");
    }

    // ── Missing items field → HTTP 400 ───────────────────────────────────────

    @Test
    void missingItemsField_returns400() throws Exception {
        RegisterSaleHandler handler = new RegisterSaleHandler(mockDynamoDbClient);
        String body = """
                {"productId":"p1","quantity":1,"unitPrice":9.99}
                """;
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithBody(body), null);

        assertEquals(400, response.getStatusCode());
    }

    // ── Item with empty productId → HTTP 400 ─────────────────────────────────

    @Test
    void emptyProductId_returns400() throws Exception {
        RegisterSaleHandler handler = new RegisterSaleHandler(mockDynamoDbClient);
        String body = """
                {"items":[{"productId":"","quantity":1,"unitPrice":9.99}]}
                """;
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithBody(body), null);

        assertEquals(400, response.getStatusCode());
        Map<String, Object> rb = parseBody(response.getBody());
        assertTrue(rb.get("error").toString().contains("productId"));
    }

    // ── Item with quantity = 0 → HTTP 400 ────────────────────────────────────

    @Test
    void quantityZero_returns400() throws Exception {
        RegisterSaleHandler handler = new RegisterSaleHandler(mockDynamoDbClient);
        String body = """
                {"items":[{"productId":"p1","quantity":0,"unitPrice":9.99}]}
                """;
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithBody(body), null);

        assertEquals(400, response.getStatusCode());
        Map<String, Object> rb = parseBody(response.getBody());
        assertTrue(rb.get("error").toString().contains("quantity"));
    }

    // ── Item with unitPrice = 0 → HTTP 400 ───────────────────────────────────

    @Test
    void unitPriceZero_returns400() throws Exception {
        RegisterSaleHandler handler = new RegisterSaleHandler(mockDynamoDbClient);
        String body = """
                {"items":[{"productId":"p1","quantity":1,"unitPrice":0}]}
                """;
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithBody(body), null);

        assertEquals(400, response.getStatusCode());
        Map<String, Object> rb = parseBody(response.getBody());
        assertTrue(rb.get("error").toString().contains("unitPrice"));
    }

    // ── DynamoDB error → HTTP 500 ─────────────────────────────────────────────

    @Test
    @SuppressWarnings("unchecked")
    void dynamoDbException_returns500() throws Exception {
        when(mockDynamoDbClient.putItem(any(Consumer.class)))
                .thenThrow(new RuntimeException("DynamoDB unavailable"));

        RegisterSaleHandler handler = new RegisterSaleHandler(mockDynamoDbClient);
        String body = """
                {"items":[{"productId":"p1","quantity":1,"unitPrice":9.99}]}
                """;
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithBody(body), null);

        assertEquals(500, response.getStatusCode());
        Map<String, Object> rb = parseBody(response.getBody());
        assertEquals("Internal server error", rb.get("error"));
    }

    // ── detail.items has correct subtotals ───────────────────────────────────

    @Test
    @SuppressWarnings("unchecked")
    void detailItems_haveCorrectSubtotals() throws Exception {
        when(mockDynamoDbClient.putItem(any(Consumer.class)))
                .thenReturn(PutItemResponse.builder().build());

        RegisterSaleHandler handler = new RegisterSaleHandler(mockDynamoDbClient);
        String body = """
                {"items":[
                  {"productId":"p1","quantity":3,"unitPrice":1299.99}
                ]}
                """;
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithBody(body), null);

        assertEquals(201, response.getStatusCode());
        Map<String, Object> rb = parseBody(response.getBody());
        Map<String, Object> detail = (Map<String, Object>) rb.get("detail");
        List<Map<String, Object>> items = (List<Map<String, Object>>) detail.get("items");

        double subtotal = ((Number) items.get(0).get("subtotal")).doubleValue();
        assertEquals(3899.97, subtotal, 0.001);
    }

    // Feature: pos-frontend, Property 17: totalPrice correct + full response
    @Property
    @SuppressWarnings("unchecked")
    void computesTotalPriceAndReturnsCompleteResponse(@ForAll("validSaleCarts") List<SaleInput> items)
            throws Exception {
        DynamoDbClient dynamoDbClient = mock(DynamoDbClient.class);
        when(dynamoDbClient.putItem(any(Consumer.class))).thenReturn(PutItemResponse.builder().build());

        RegisterSaleHandler handler = new RegisterSaleHandler(dynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithBody(bodyFromItems(items)), null);

        assertEquals(201, response.getStatusCode());
        Map<String, Object> body = parseBody(response.getBody());
        assertTrue(UUID_V4.matcher((String) body.get("saleId")).matches());
        assertDoesNotThrow(() -> Instant.parse((String) body.get("createdAt")));
        assertEquals(expectedTotal(items), ((Number) body.get("totalPrice")).doubleValue(), 0.001);

        Map<String, Object> detail = (Map<String, Object>) body.get("detail");
        assertEquals(expectedTotal(items), ((Number) detail.get("totalPrice")).doubleValue(), 0.001);
        assertEquals(items.size(), ((List<Map<String, Object>>) detail.get("items")).size());
    }

    // Feature: pos-frontend, Property 18: Single DynamoDB write with correct structure
    @Property
    void writesExactlyOneDynamoDbItemWithDetailMap(@ForAll("validSaleCarts") List<SaleInput> items)
            throws Exception {
        DynamoDbClient dynamoDbClient = mock(DynamoDbClient.class);
        AtomicReference<PutItemRequest> captured = capturePutItem(dynamoDbClient);

        RegisterSaleHandler handler = new RegisterSaleHandler(dynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithBody(bodyFromItems(items)), null);

        assertEquals(201, response.getStatusCode());
        verify(dynamoDbClient).putItem(any(Consumer.class));

        Map<String, AttributeValue> item = captured.get().item();
        assertTrue(item.containsKey("saleId"));
        assertTrue(item.containsKey("detail"));

        Map<String, AttributeValue> detail = item.get("detail").m();
        assertTrue(detail.containsKey("createdAt"));
        assertEquals(BigDecimal.valueOf(expectedTotal(items)).setScale(2, RoundingMode.HALF_UP).toPlainString(),
                detail.get("totalPrice").n());
        assertEquals(items.size(), detail.get("items").l().size());
    }

    // Feature: pos-frontend, Property 19: Invalid items return 400
    @Property
    void rejectsInvalidItemsWithoutWritingToDynamoDb(@ForAll("validSaleItems") SaleInput validItem)
            throws Exception {
        DynamoDbClient dynamoDbClient = mock(DynamoDbClient.class);
        List<Map<String, Object>> invalidItems = new ArrayList<>();
        invalidItems.add(validItem.asMap());
        invalidItems.add(Map.of("productId", " ", "quantity", 1, "unitPrice", 1.00));

        RegisterSaleHandler handler = new RegisterSaleHandler(dynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(
                eventWithBody(MAPPER.writeValueAsString(Map.of("items", invalidItems))),
                null
        );

        assertEquals(400, response.getStatusCode());
        assertFalse(parseBody(response.getBody()).get("error").toString().isBlank());
        verify(dynamoDbClient, never()).putItem(any(Consumer.class));
    }
}
