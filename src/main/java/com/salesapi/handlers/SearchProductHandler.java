package com.salesapi.handlers;

import com.amazonaws.services.lambda.runtime.Context;
import com.amazonaws.services.lambda.runtime.RequestHandler;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPResponse;
import com.salesapi.utils.ResponseBuilder;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.GetItemRequest;
import software.amazon.awssdk.services.dynamodb.model.GetItemResponse;
import software.amazon.awssdk.services.dynamodb.model.ScanRequest;
import software.amazon.awssdk.services.dynamodb.model.ScanResponse;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * AWS Lambda handler for GET /products/search.
 * Validates the query parameter {@code q} and performs DynamoDB search logic:
 * <ol>
 *   <li>Exact match by {@code productId} via {@code GetItem}</li>
 *   <li>Case-insensitive name fragment search via {@code Scan} (max 20 results, sorted by name)</li>
 * </ol>
 *
 * <p>Validation rules (per design error-handling table):
 * <ul>
 *   <li>{@code q} absent or empty → HTTP 400 "Search parameter 'q' is required"</li>
 *   <li>{@code q} longer than 100 characters → HTTP 400 "Search parameter 'q' must not exceed 100 characters"</li>
 * </ul>
 *
 * <p>Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7
 */
public class SearchProductHandler implements RequestHandler<APIGatewayV2HTTPEvent, APIGatewayV2HTTPResponse> {

    private static final int MAX_RESULTS = 20;

    private final DynamoDbClient dynamoDbClient;

    /**
     * No-arg constructor used by the AWS Lambda runtime — creates a real DynamoDbClient.
     */
    public SearchProductHandler() {
        this.dynamoDbClient = DynamoDbClient.create();
    }

    /**
     * Constructor for testability — accepts an injected DynamoDbClient.
     *
     * @param dynamoDbClient the DynamoDB client to use
     */
    public SearchProductHandler(DynamoDbClient dynamoDbClient) {
        this.dynamoDbClient = dynamoDbClient;
    }

    @Override
    public APIGatewayV2HTTPResponse handleRequest(APIGatewayV2HTTPEvent event, Context context) {
        // Step 1: Extract query parameter q
        String q = extractQueryParam(event, "q");
        String normalizedQ = q == null ? null : q.trim();

        // Step 2: Validate q — absent or empty → 400
        if (normalizedQ == null || normalizedQ.isEmpty()) {
            return ResponseBuilder.error(400, "Search parameter 'q' is required");
        }

        // Step 3: Validate q — exceeds 100 characters → 400
        if (normalizedQ.length() > 100) {
            return ResponseBuilder.error(400, "Search parameter 'q' must not exceed 100 characters");
        }

        String tableName = System.getenv("PRODUCTS_TABLE_NAME");

        try {
            // Step 4: Exact match — GetItem by productId
            GetItemRequest getItemRequest = GetItemRequest.builder()
                    .tableName(tableName)
                    .key(Map.of("productId", AttributeValue.builder().s(normalizedQ).build()))
                    .build();

            GetItemResponse getItemResponse = dynamoDbClient.getItem(getItemRequest);

            if (getItemResponse != null && getItemResponse.hasItem() && !getItemResponse.item().isEmpty()) {
                // Exact match found — return single-element array
                Map<String, Object> product = mapToProduct(getItemResponse.item());
                return ResponseBuilder.success(200, List.of(product));
            }

            // Step 5: Name fragment fallback — Scan all items and filter case-insensitively in Java
            String qLower = normalizedQ.toLowerCase();

            ScanRequest scanRequest = ScanRequest.builder()
                    .tableName(tableName)
                    .build();

            ScanResponse scanResponse = dynamoDbClient.scan(scanRequest);

            // Collect items whose lowercased name contains qLower
            List<Map<String, Object>> results = new ArrayList<>();
            if (scanResponse != null) {
                for (Map<String, AttributeValue> item : scanResponse.items()) {
                    String name = item.containsKey("name") ? item.get("name").s() : "";
                    if (name.toLowerCase().contains(qLower)) {
                        results.add(mapToProduct(item));
                    }
                }
            }

            // Sort alphabetically by name ascending
            results.sort(Comparator.comparing(p -> ((String) p.get("name")).toLowerCase()));

            // Limit to MAX_RESULTS
            if (results.size() > MAX_RESULTS) {
                results = results.subList(0, MAX_RESULTS);
            }

            return ResponseBuilder.success(200, results);

        } catch (Exception e) {
            System.err.println("DynamoDB error: " + e.getMessage());
            return ResponseBuilder.error(500, "Internal server error");
        }
    }

    /**
     * Maps a DynamoDB item (map of AttributeValue) to a product map suitable for JSON serialization.
     *
     * @param item the DynamoDB item attributes
     * @return a Map with keys productId, name, price, stock
     */
    private Map<String, Object> mapToProduct(Map<String, AttributeValue> item) {
        Map<String, Object> product = new HashMap<>();
        product.put("productId", item.containsKey("productId") ? item.get("productId").s() : "");
        product.put("name", item.containsKey("name") ? item.get("name").s() : "");
        product.put("price", item.containsKey("price") ? Double.parseDouble(item.get("price").n()) : 0.0);
        product.put("stock", item.containsKey("stock") ? (int) Double.parseDouble(item.get("stock").n()) : 0);
        return product;
    }

    /**
     * Extracts a query string parameter from the event.
     *
     * @param event     the API Gateway event
     * @param paramName the name of the query parameter
     * @return the parameter value, or {@code null} if absent
     */
    private String extractQueryParam(APIGatewayV2HTTPEvent event, String paramName) {
        Map<String, String> params = event.getQueryStringParameters();
        if (params == null) {
            return null;
        }
        return params.get(paramName);
    }
}
