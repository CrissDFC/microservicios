package com.salesapi.handlers;

import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPResponse;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.PutItemRequest;
import software.amazon.awssdk.services.dynamodb.model.PutItemResponse;

import java.util.Map;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

/**
 * Unit tests for RegisterProductHandler.
 * Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5, 1.6
 */
@ExtendWith(MockitoExtension.class)
class RegisterProductHandlerTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Mock
    DynamoDbClient mockDynamoDbClient;

    // ── Helper ────────────────────────────────────────────────────────────────

    private APIGatewayV2HTTPEvent eventWithBody(String body) {
        APIGatewayV2HTTPEvent event = new APIGatewayV2HTTPEvent();
        event.setBody(body);
        return event;
    }

    private Map<String, Object> parseBody(String json) throws Exception {
        return MAPPER.readValue(json, new TypeReference<>() {});
    }

    // ── Test 1: Valid body → HTTP 201 with productId, name, price, stock ─────

    @Test
    void validBody_returns201WithAllFields() throws Exception {
        when(mockDynamoDbClient.putItem(any(Consumer.class)))
                .thenReturn(PutItemResponse.builder().build());

        RegisterProductHandler handler = new RegisterProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPEvent event = eventWithBody(
                "{\"name\":\"Widget\",\"price\":9.99,\"stock\":100}");

        APIGatewayV2HTTPResponse response = handler.handleRequest(event, null);

        assertEquals(201, response.getStatusCode());

        Map<String, Object> body = parseBody(response.getBody());
        assertTrue(body.containsKey("productId"), "Response must contain productId");
        assertTrue(body.containsKey("name"), "Response must contain name");
        assertTrue(body.containsKey("price"), "Response must contain price");
        assertTrue(body.containsKey("stock"), "Response must contain stock");

        // productId must be UUID v4 format
        String productId = (String) body.get("productId");
        assertTrue(productId.matches(
                "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}"),
                "productId must be a UUID v4: " + productId);

        assertEquals("Widget", body.get("name"));
        assertEquals(9.99, ((Number) body.get("price")).doubleValue(), 0.001);
        assertEquals(100, ((Number) body.get("stock")).intValue());
    }

    // ── Test 2: Missing name → HTTP 400 ──────────────────────────────────────

    @Test
    void missingName_returns400WithNameError() throws Exception {
        RegisterProductHandler handler = new RegisterProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPEvent event = eventWithBody(
                "{\"price\":9.99,\"stock\":100}");

        APIGatewayV2HTTPResponse response = handler.handleRequest(event, null);

        assertEquals(400, response.getStatusCode());
        Map<String, Object> body = parseBody(response.getBody());
        assertTrue(body.get("error").toString().contains("Missing required field: name"),
                "Error must mention 'Missing required field: name', got: " + body.get("error"));
    }

    // ── Test 3: Missing price → HTTP 400 ─────────────────────────────────────

    @Test
    void missingPrice_returns400WithPriceError() throws Exception {
        RegisterProductHandler handler = new RegisterProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPEvent event = eventWithBody(
                "{\"name\":\"Widget\",\"stock\":100}");

        APIGatewayV2HTTPResponse response = handler.handleRequest(event, null);

        assertEquals(400, response.getStatusCode());
        Map<String, Object> body = parseBody(response.getBody());
        assertTrue(body.get("error").toString().contains("Missing required field: price"),
                "Error must mention 'Missing required field: price', got: " + body.get("error"));
    }

    // ── Test 4: Missing stock → HTTP 400 ─────────────────────────────────────

    @Test
    void missingStock_returns400WithStockError() throws Exception {
        RegisterProductHandler handler = new RegisterProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPEvent event = eventWithBody(
                "{\"name\":\"Widget\",\"price\":9.99}");

        APIGatewayV2HTTPResponse response = handler.handleRequest(event, null);

        assertEquals(400, response.getStatusCode());
        Map<String, Object> body = parseBody(response.getBody());
        assertTrue(body.get("error").toString().contains("Missing required field: stock"),
                "Error must mention 'Missing required field: stock', got: " + body.get("error"));
    }

    // ── Test 5: Blank/whitespace name → HTTP 400 ─────────────────────────────

    @Test
    void blankName_returns400WithNameMustBeNonEmptyError() throws Exception {
        RegisterProductHandler handler = new RegisterProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPEvent event = eventWithBody(
                "{\"name\":\"   \",\"price\":9.99,\"stock\":100}");

        APIGatewayV2HTTPResponse response = handler.handleRequest(event, null);

        assertEquals(400, response.getStatusCode());
        Map<String, Object> body = parseBody(response.getBody());
        assertEquals("name must be a non-empty string", body.get("error"),
                "Error must be 'name must be a non-empty string', got: " + body.get("error"));
    }

    // ── Test 6: Invalid price (0) → HTTP 400 ─────────────────────────────────

    @Test
    void zeroPriceInvalid_returns400WithPriceError() throws Exception {
        RegisterProductHandler handler = new RegisterProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPEvent event = eventWithBody(
                "{\"name\":\"Widget\",\"price\":0,\"stock\":100}");

        APIGatewayV2HTTPResponse response = handler.handleRequest(event, null);

        assertEquals(400, response.getStatusCode());
        Map<String, Object> body = parseBody(response.getBody());
        assertEquals("price must be a positive number with up to 2 decimal places", body.get("error"),
                "Error must be 'price must be a positive number with up to 2 decimal places', got: " + body.get("error"));
    }

    // ── Test 7: Invalid stock (-1) → HTTP 400 ────────────────────────────────

    @Test
    void negativeStockInvalid_returns400WithStockError() throws Exception {
        RegisterProductHandler handler = new RegisterProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPEvent event = eventWithBody(
                "{\"name\":\"Widget\",\"price\":9.99,\"stock\":-1}");

        APIGatewayV2HTTPResponse response = handler.handleRequest(event, null);

        assertEquals(400, response.getStatusCode());
        Map<String, Object> body = parseBody(response.getBody());
        assertEquals("stock must be a non-negative integer not exceeding 999999", body.get("error"),
                "Error must be 'stock must be a non-negative integer not exceeding 999999', got: " + body.get("error"));
    }

    // ── Test 8: Null body → HTTP 400 (missing name) ───────────────────────────

    @Test
    void nullBody_returns400WithNameError() throws Exception {
        RegisterProductHandler handler = new RegisterProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPEvent event = eventWithBody(null);

        APIGatewayV2HTTPResponse response = handler.handleRequest(event, null);

        assertEquals(400, response.getStatusCode());
        Map<String, Object> body = parseBody(response.getBody());
        assertTrue(body.get("error").toString().contains("Missing required field: name"),
                "Error must mention 'Missing required field: name', got: " + body.get("error"));
    }

    // ── Test 9: DynamoDB throws exception → HTTP 500 ─────────────────────────

    @Test
    void dynamoDbException_returns500WithInternalServerError() throws Exception {
        when(mockDynamoDbClient.putItem(any(Consumer.class)))
                .thenThrow(new RuntimeException("DynamoDB unavailable"));

        RegisterProductHandler handler = new RegisterProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPEvent event = eventWithBody(
                "{\"name\":\"Widget\",\"price\":9.99,\"stock\":100}");

        APIGatewayV2HTTPResponse response = handler.handleRequest(event, null);

        assertEquals(500, response.getStatusCode());
        Map<String, Object> body = parseBody(response.getBody());
        assertEquals("Internal server error", body.get("error"),
                "Error must be 'Internal server error', got: " + body.get("error"));
    }
}
