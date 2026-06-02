package com.salesapi.handlers;

import com.amazonaws.services.lambda.runtime.Context;
import com.amazonaws.services.lambda.runtime.RequestHandler;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPResponse;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.salesapi.utils.ResponseBuilder;
import com.salesapi.utils.ValidationResult;
import com.salesapi.utils.Validator;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;

/**
 * AWS Lambda handler for POST /products.
 * Validates the request body, persists the product to DynamoDB, and returns HTTP 201.
 *
 * Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 6.1, 6.2, 6.3, 6.4
 */
public class RegisterProductHandler implements RequestHandler<APIGatewayV2HTTPEvent, APIGatewayV2HTTPResponse> {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private final DynamoDbClient dynamoDbClient;

    /**
     * No-arg constructor used by AWS Lambda runtime — creates a real DynamoDbClient.
     */
    public RegisterProductHandler() {
        this.dynamoDbClient = DynamoDbClient.create();
    }

    /**
     * Constructor for testability — accepts an injected DynamoDbClient.
     *
     * @param dynamoDbClient the DynamoDB client to use
     */
    public RegisterProductHandler(DynamoDbClient dynamoDbClient) {
        this.dynamoDbClient = dynamoDbClient;
    }

    @Override
    public APIGatewayV2HTTPResponse handleRequest(APIGatewayV2HTTPEvent event, Context context) {
        // Step 1: Parse request body
        Map<String, Object> body = parseBody(event.getBody());

        // Step 2: Validate fields in order: name → price → stock
        ValidationResult nameResult = Validator.validateName(body.get("name"));
        if (!nameResult.valid()) {
            return ResponseBuilder.error(400, nameResult.error());
        }

        ValidationResult priceResult = Validator.validatePrice(body.get("price"));
        if (!priceResult.valid()) {
            return ResponseBuilder.error(400, priceResult.error());
        }

        ValidationResult stockResult = Validator.validateStock(body.get("stock"));
        if (!stockResult.valid()) {
            return ResponseBuilder.error(400, stockResult.error());
        }

        // Step 3: Extract validated values
        String name = ((String) body.get("name")).trim();
        double price = ((Number) body.get("price")).doubleValue();
        long stock = (long) ((Number) body.get("stock")).doubleValue();

        // Step 4: Generate numeric productId (13-digit EAN-13 style barcode)
        String productId = generateNumericId();

        // Step 5: Build DynamoDB item
        Map<String, AttributeValue> item = new HashMap<>();
        item.put("productId", AttributeValue.builder().s(productId).build());
        item.put("name", AttributeValue.builder().s(name).build());
        item.put("price", AttributeValue.builder().n(String.valueOf(price)).build());
        item.put("stock", AttributeValue.builder().n(String.valueOf(stock)).build());

        // Step 6: Persist to DynamoDB
        try {
            dynamoDbClient.putItem(r -> r
                    .tableName(System.getenv("PRODUCTS_TABLE_NAME"))
                    .item(item));
        } catch (Exception e) {
            System.err.println("DynamoDB error: " + e.getMessage());
            return ResponseBuilder.error(500, "Internal server error");
        }

        // Step 7: Return 201 with created product
        return ResponseBuilder.success(201, Map.of(
                "productId", productId,
                "name", name,
                "price", price,
                "stock", stock
        ));
    }

    /**
     * Generates a 13-digit numeric product ID (EAN-13 style barcode simulation).
     * Format: 7790 + 9 random digits (prefix 7790 = Colombia/Argentina region code).
     */
    private String generateNumericId() {
        long random9 = ThreadLocalRandom.current().nextLong(100_000_000L, 999_999_999L);
        return "7790" + random9;
    }

    /**
     * Parses the event body JSON into a Map. Returns an empty map if the body is
     * null, blank, or contains invalid JSON.
     */
    private Map<String, Object> parseBody(String rawBody) {
        if (rawBody == null || rawBody.isBlank()) {
            return new HashMap<>();
        }
        try {
            return OBJECT_MAPPER.readValue(rawBody, new TypeReference<Map<String, Object>>() {});
        } catch (Exception e) {
            return new HashMap<>();
        }
    }
}
