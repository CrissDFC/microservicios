package com.salesapi.handlers;

import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPResponse;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import net.jqwik.api.Arbitraries;
import net.jqwik.api.Arbitrary;
import net.jqwik.api.ForAll;
import net.jqwik.api.Provide;
import net.jqwik.api.Property;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.GetItemRequest;
import software.amazon.awssdk.services.dynamodb.model.GetItemResponse;
import software.amazon.awssdk.services.dynamodb.model.ScanRequest;
import software.amazon.awssdk.services.dynamodb.model.ScanResponse;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Unit tests for SearchProductHandler.
 * Covers: input validation (task 1.1) + DynamoDB search logic (task 1.7).
 * Validates: Requirements 5.1–5.7
 */
@ExtendWith(MockitoExtension.class)
class SearchProductHandlerTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Mock
    DynamoDbClient mockDynamoDbClient;

    // ── Helpers ───────────────────────────────────────────────────────────────

    private APIGatewayV2HTTPEvent eventWithQ(String q) {
        APIGatewayV2HTTPEvent event = new APIGatewayV2HTTPEvent();
        if (q != null) {
            event.setQueryStringParameters(Map.of("q", q));
        }
        return event;
    }

    private APIGatewayV2HTTPEvent eventWithNoParams() {
        return new APIGatewayV2HTTPEvent();
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> parseList(String json) throws Exception {
        return MAPPER.readValue(json, new TypeReference<>() {});
    }

    private Map<String, Object> parseMap(String json) throws Exception {
        return MAPPER.readValue(json, new TypeReference<>() {});
    }

    private Map<String, AttributeValue> productItem(String productId, String name, double price, int stock) {
        return Map.of(
                "productId", AttributeValue.builder().s(productId).build(),
                "name",      AttributeValue.builder().s(name).build(),
                "price",     AttributeValue.builder().n(String.valueOf(price)).build(),
                "stock",     AttributeValue.builder().n(String.valueOf(stock)).build()
        );
    }

    @Provide
    Arbitrary<String> invalidSearchTerms() {
        return Arbitraries.oneOf(
                Arbitraries.of("", " ", "   ", "\t", "\n"),
                Arbitraries.strings().withCharRange('a', 'z').ofMinLength(101).ofMaxLength(150)
        );
    }

    @Provide
    Arbitrary<String> nonBlankSearchTerms() {
        return Arbitraries.strings()
                .withCharRange('a', 'z')
                .ofMinLength(1)
                .ofMaxLength(40)
                .filter(term -> !term.isBlank());
    }

    @Provide
    Arbitrary<List<String>> matchingProductNames() {
        return Arbitraries.strings()
                .withCharRange('a', 'z')
                .ofMinLength(1)
                .ofMaxLength(20)
                .map(value -> value + " widget")
                .list()
                .ofMinSize(21)
                .ofMaxSize(40);
    }

    // ── Validation: q absent → HTTP 400 ──────────────────────────────────────

    @Test
    void missingQ_returns400WithRequiredError() throws Exception {
        SearchProductHandler handler = new SearchProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithNoParams(), null);

        assertEquals(400, response.getStatusCode());
        assertEquals("Search parameter 'q' is required", parseMap(response.getBody()).get("error"));
    }

    // Feature: pos-frontend, Property 12: Invalid q returns 400
    @Property
    void invalidQ_returns400(@ForAll("invalidSearchTerms") String q) throws Exception {
        DynamoDbClient dynamoDbClient = mock(DynamoDbClient.class);
        SearchProductHandler handler = new SearchProductHandler(dynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithQ(q), null);

        assertEquals(400, response.getStatusCode());
        assertTrue(parseMap(response.getBody()).containsKey("error"));
    }

    // ── Validation: q empty string → HTTP 400 ────────────────────────────────

    @Test
    void emptyQ_returns400WithRequiredError() throws Exception {
        SearchProductHandler handler = new SearchProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithQ(""), null);

        assertEquals(400, response.getStatusCode());
        assertEquals("Search parameter 'q' is required", parseMap(response.getBody()).get("error"));
    }

    // ── Validation: q exactly 100 chars → HTTP 200 ───────────────────────────

    @Test
    void qExactly100Chars_returns200() {
        SearchProductHandler handler = new SearchProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithQ("a".repeat(100)), null);
        assertEquals(200, response.getStatusCode());
    }

    // ── Validation: q 101 chars → HTTP 400 ───────────────────────────────────

    @Test
    void qExceeds100Chars_returns400WithLengthError() throws Exception {
        SearchProductHandler handler = new SearchProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithQ("a".repeat(101)), null);

        assertEquals(400, response.getStatusCode());
        assertEquals("Search parameter 'q' must not exceed 100 characters",
                parseMap(response.getBody()).get("error"));
    }

    // ── Validation: valid q (1 char) → HTTP 200 ──────────────────────────────

    @Test
    void validQ_singleChar_returns200() {
        SearchProductHandler handler = new SearchProductHandler(mockDynamoDbClient);
        assertEquals(200, handler.handleRequest(eventWithQ("a"), null).getStatusCode());
    }

    // ── Content-Type headers ──────────────────────────────────────────────────

    @Test
    void errorResponse_hasJsonContentType() {
        SearchProductHandler handler = new SearchProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithNoParams(), null);
        assertEquals("application/json", response.getHeaders().get("Content-Type"));
    }

    @Test
    void successResponse_hasJsonContentType() {
        SearchProductHandler handler = new SearchProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithQ("widget"), null);
        assertEquals("application/json", response.getHeaders().get("Content-Type"));
    }

    // ── DynamoDB: exact match found → returns single-element array ────────────

    @Test
    void exactMatch_returnsSingleProduct() throws Exception {
        Map<String, AttributeValue> item = productItem("prod-001", "Widget", 9.99, 50);
        when(mockDynamoDbClient.getItem(any(GetItemRequest.class)))
                .thenReturn(GetItemResponse.builder().item(item).build());

        SearchProductHandler handler = new SearchProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithQ("prod-001"), null);

        assertEquals(200, response.getStatusCode());
        List<Map<String, Object>> results = parseList(response.getBody());
        assertEquals(1, results.size());
        assertEquals("prod-001", results.get(0).get("productId"));
        assertEquals("Widget", results.get(0).get("name"));
    }

    // Feature: pos-frontend, Property 10: Exact match priority
    @Property
    void exactMatch_takesPriorityOverNameSearch(@ForAll("nonBlankSearchTerms") String q) throws Exception {
        DynamoDbClient dynamoDbClient = mock(DynamoDbClient.class);
        Map<String, AttributeValue> item = productItem(q, "Also Matches " + q, 9.99, 50);
        when(dynamoDbClient.getItem(any(GetItemRequest.class)))
                .thenReturn(GetItemResponse.builder().item(item).build());

        SearchProductHandler handler = new SearchProductHandler(dynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithQ(q), null);

        assertEquals(200, response.getStatusCode());
        List<Map<String, Object>> results = parseList(response.getBody());
        assertEquals(1, results.size());
        assertEquals(q, results.get(0).get("productId"));
        verify(dynamoDbClient, never()).scan(any(ScanRequest.class));
    }

    // ── DynamoDB: no exact match → falls back to name fragment search ─────────

    @Test
    void noExactMatch_nameFragmentReturnsMatches() throws Exception {
        // GetItem returns empty (no exact match)
        when(mockDynamoDbClient.getItem(any(GetItemRequest.class)))
                .thenReturn(GetItemResponse.builder().build());

        // Scan returns two products whose names contain "wid"
        List<Map<String, AttributeValue>> scanItems = List.of(
                productItem("p1", "Widget Pro", 19.99, 10),
                productItem("p2", "Mini Widget", 5.99, 100)
        );
        when(mockDynamoDbClient.scan(any(ScanRequest.class)))
                .thenReturn(ScanResponse.builder().items(scanItems).build());

        SearchProductHandler handler = new SearchProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithQ("wid"), null);

        assertEquals(200, response.getStatusCode());
        List<Map<String, Object>> results = parseList(response.getBody());
        assertEquals(2, results.size());
        // Results must be sorted alphabetically by name: "Mini Widget" < "Widget Pro"
        assertEquals("Mini Widget", results.get(0).get("name"));
        assertEquals("Widget Pro", results.get(1).get("name"));
    }

    // ── DynamoDB: no match at all → returns empty array ───────────────────────

    @Test
    void noMatch_returnsEmptyArray() throws Exception {
        when(mockDynamoDbClient.getItem(any(GetItemRequest.class)))
                .thenReturn(GetItemResponse.builder().build());
        when(mockDynamoDbClient.scan(any(ScanRequest.class)))
                .thenReturn(ScanResponse.builder().items(List.of()).build());

        SearchProductHandler handler = new SearchProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithQ("nonexistent"), null);

        assertEquals(200, response.getStatusCode());
        List<Map<String, Object>> results = parseList(response.getBody());
        assertTrue(results.isEmpty());
    }

    // ── DynamoDB: name search is case-insensitive ─────────────────────────────

    @Test
    void nameSearch_isCaseInsensitive() throws Exception {
        when(mockDynamoDbClient.getItem(any(GetItemRequest.class)))
                .thenReturn(GetItemResponse.builder().build());

        List<Map<String, AttributeValue>> scanItems = List.of(
                productItem("p1", "WIDGET", 9.99, 5)
        );
        when(mockDynamoDbClient.scan(any(ScanRequest.class)))
                .thenReturn(ScanResponse.builder().items(scanItems).build());

        SearchProductHandler handler = new SearchProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithQ("widget"), null);

        assertEquals(200, response.getStatusCode());
        List<Map<String, Object>> results = parseList(response.getBody());
        assertEquals(1, results.size());
        assertEquals("WIDGET", results.get(0).get("name"));
    }

    // ── DynamoDB: scan returns >20 items → capped at 20 ──────────────────────

    @Test
    void nameSearch_cappedAt20Results() throws Exception {
        when(mockDynamoDbClient.getItem(any(GetItemRequest.class)))
                .thenReturn(GetItemResponse.builder().build());

        // Build 25 matching products
        List<Map<String, AttributeValue>> scanItems = new java.util.ArrayList<>();
        for (int i = 1; i <= 25; i++) {
            scanItems.add(productItem("p" + i, "Product " + String.format("%02d", i), 1.0, 1));
        }
        when(mockDynamoDbClient.scan(any(ScanRequest.class)))
                .thenReturn(ScanResponse.builder().items(scanItems).build());

        SearchProductHandler handler = new SearchProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithQ("product"), null);

        assertEquals(200, response.getStatusCode());
        List<Map<String, Object>> results = parseList(response.getBody());
        assertEquals(20, results.size());
    }

    // Feature: pos-frontend, Property 11: Name search ordered and capped
    @Property
    void nameSearch_isAlphabeticallyOrderedAndCappedAt20(
            @ForAll("matchingProductNames") List<String> names
    ) throws Exception {
        DynamoDbClient dynamoDbClient = mock(DynamoDbClient.class);
        when(dynamoDbClient.getItem(any(GetItemRequest.class)))
                .thenReturn(GetItemResponse.builder().build());

        List<Map<String, AttributeValue>> scanItems = new java.util.ArrayList<>();
        for (int i = 0; i < names.size(); i++) {
            scanItems.add(productItem("p" + i, names.get(i), 1.0, 1));
        }
        when(dynamoDbClient.scan(any(ScanRequest.class)))
                .thenReturn(ScanResponse.builder().items(scanItems).build());

        SearchProductHandler handler = new SearchProductHandler(dynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithQ("widget"), null);

        assertEquals(200, response.getStatusCode());
        List<Map<String, Object>> results = parseList(response.getBody());
        assertTrue(results.size() <= 20);
        List<String> resultNames = results.stream()
                .map(product -> (String) product.get("name"))
                .toList();
        List<String> sorted = resultNames.stream()
                .sorted(String.CASE_INSENSITIVE_ORDER)
                .toList();
        assertEquals(sorted, resultNames);
    }

    // ── DynamoDB: exception → HTTP 500 ───────────────────────────────────────

    @Test
    void dynamoDbException_returns500() throws Exception {
        when(mockDynamoDbClient.getItem(any(GetItemRequest.class)))
                .thenThrow(new RuntimeException("DynamoDB unavailable"));

        SearchProductHandler handler = new SearchProductHandler(mockDynamoDbClient);
        APIGatewayV2HTTPResponse response = handler.handleRequest(eventWithQ("widget"), null);

        assertEquals(500, response.getStatusCode());
        assertEquals("Internal server error", parseMap(response.getBody()).get("error"));
    }
}
