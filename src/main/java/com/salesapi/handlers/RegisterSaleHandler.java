package com.salesapi.handlers;

import com.amazonaws.services.lambda.runtime.Context;
import com.amazonaws.services.lambda.runtime.RequestHandler;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPResponse;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.salesapi.utils.ResponseBuilder;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.ReturnValue;
import software.amazon.awssdk.services.dynamodb.model.UpdateItemRequest;
import software.amazon.awssdk.services.dynamodb.model.UpdateItemResponse;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * AWS Lambda handler for POST /sales.
 *
 * Accepts the full cart as a single request and stores ONE DynamoDB item per sale
 * (non-relational model) with a {@code detail} Map attribute.
 *
 * Request body:
 * <pre>
 * {
 *   "items": [
 *     { "productId": "uuid1", "quantity": 2, "unitPrice": 9.99 },
 *     { "productId": "uuid2", "quantity": 1, "unitPrice": 49.99 }
 *   ]
 * }
 * </pre>
 *
 * Validates: Requirements 9.1–9.7
 */
public class RegisterSaleHandler implements RequestHandler<APIGatewayV2HTTPEvent, APIGatewayV2HTTPResponse> {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private final DynamoDbClient dynamoDbClient;

    /** No-arg constructor used by AWS Lambda runtime. */
    public RegisterSaleHandler() {
        this.dynamoDbClient = DynamoDbClient.create();
    }

    /** Constructor for testability — accepts an injected DynamoDbClient. */
    public RegisterSaleHandler(DynamoDbClient dynamoDbClient) {
        this.dynamoDbClient = dynamoDbClient;
    }

    @Override
    public APIGatewayV2HTTPResponse handleRequest(APIGatewayV2HTTPEvent event, Context context) {

        // Step 1: Parse body
        Map<String, Object> body = parseBody(event.getBody());
        if (body == null) {
            return ResponseBuilder.error(400, "Request body is required and must be valid JSON");
        }

        // Step 2: Extract and validate items array
        Object itemsObj = body.get("items");
        if (!(itemsObj instanceof List)) {
            return ResponseBuilder.error(400, "items array must contain at least one item");
        }

        @SuppressWarnings("unchecked")
        List<Object> rawItems = (List<Object>) itemsObj;
        if (rawItems.isEmpty()) {
            return ResponseBuilder.error(400, "items array must contain at least one item");
        }

        // Step 3: Validate each item
        List<Map<String, Object>> validatedItems = new ArrayList<>();
        for (Object rawItem : rawItems) {
            if (!(rawItem instanceof Map)) {
                return ResponseBuilder.error(400, "Each item must be a JSON object");
            }
            @SuppressWarnings("unchecked")
            Map<String, Object> item = (Map<String, Object>) rawItem;

            // Validate productId
            Object productIdObj = item.get("productId");
            if (productIdObj == null || productIdObj.toString().trim().isEmpty()) {
                return ResponseBuilder.error(400, "productId is required for all items");
            }

            // Validate quantity
            Object quantityObj = item.get("quantity");
            if (quantityObj == null) {
                return ResponseBuilder.error(400, "quantity must be a positive integer");
            }
            long quantity;
            try {
                double qDouble = ((Number) quantityObj).doubleValue();
                if (qDouble != Math.floor(qDouble) || qDouble <= 0) {
                    return ResponseBuilder.error(400, "quantity must be a positive integer");
                }
                quantity = (long) qDouble;
            } catch (ClassCastException e) {
                return ResponseBuilder.error(400, "quantity must be a positive integer");
            }

            // Validate unitPrice
            Object unitPriceObj = item.get("unitPrice");
            if (unitPriceObj == null) {
                return ResponseBuilder.error(400, "unitPrice must be a positive number");
            }
            double unitPrice;
            try {
                unitPrice = ((Number) unitPriceObj).doubleValue();
                if (unitPrice <= 0) {
                    return ResponseBuilder.error(400, "unitPrice must be a positive number");
                }
            } catch (ClassCastException e) {
                return ResponseBuilder.error(400, "unitPrice must be a positive number");
            }

            Map<String, Object> validated = new HashMap<>();
            validated.put("productId", productIdObj.toString().trim());
            validated.put("quantity", quantity);
            validated.put("unitPrice", unitPrice);
            validatedItems.add(validated);
        }

        // Step 4: Generate consecutive saleId using atomic counter in DynamoDB
        String saleId;
        try {
            saleId = getNextSaleId();
        } catch (Exception e) {
            System.err.println("Counter error: " + e.getMessage());
            return ResponseBuilder.error(500, "Internal server error");
        }
        String createdAt = Instant.now().toString();

        // Step 5: Compute subtotals and totalPrice
        BigDecimal totalPrice = BigDecimal.ZERO;
        List<Map<String, Object>> responseItems = new ArrayList<>();
        List<AttributeValue> dynamoItems = new ArrayList<>();

        for (Map<String, Object> item : validatedItems) {
            String productId = (String) item.get("productId");
            long quantity = (long) item.get("quantity");
            double unitPrice = (double) item.get("unitPrice");

            BigDecimal subtotal = BigDecimal.valueOf(unitPrice)
                    .multiply(BigDecimal.valueOf(quantity))
                    .setScale(2, RoundingMode.HALF_UP);
            totalPrice = totalPrice.add(subtotal);

            // For response
            Map<String, Object> responseItem = new HashMap<>();
            responseItem.put("productId", productId);
            responseItem.put("quantity", quantity);
            responseItem.put("unitPrice", unitPrice);
            responseItem.put("subtotal", subtotal.doubleValue());
            responseItems.add(responseItem);

            // For DynamoDB list element
            Map<String, AttributeValue> dynamoItem = new HashMap<>();
            dynamoItem.put("productId", AttributeValue.builder().s(productId).build());
            dynamoItem.put("quantity", AttributeValue.builder().n(String.valueOf(quantity)).build());
            dynamoItem.put("unitPrice", AttributeValue.builder().n(String.valueOf(unitPrice)).build());
            dynamoItem.put("subtotal", AttributeValue.builder().n(subtotal.toPlainString()).build());
            dynamoItems.add(AttributeValue.builder().m(dynamoItem).build());
        }

        totalPrice = totalPrice.setScale(2, RoundingMode.HALF_UP);

        // Step 6: Build DynamoDB detail Map
        Map<String, AttributeValue> detailMap = new HashMap<>();
        detailMap.put("createdAt", AttributeValue.builder().s(createdAt).build());
        detailMap.put("totalPrice", AttributeValue.builder().n(totalPrice.toPlainString()).build());
        detailMap.put("items", AttributeValue.builder().l(dynamoItems).build());

        // Step 7: Build top-level DynamoDB item
        Map<String, AttributeValue> dynamoRecord = new HashMap<>();
        dynamoRecord.put("saleId", AttributeValue.builder().s(saleId).build());
        dynamoRecord.put("detail", AttributeValue.builder().m(detailMap).build());

        // Step 8: Write to DynamoDB
        try {
            dynamoDbClient.putItem(r -> r
                    .tableName(System.getenv("SALES_TABLE_NAME"))
                    .item(dynamoRecord));
        } catch (Exception e) {
            System.err.println("DynamoDB error: " + e.getMessage());
            return ResponseBuilder.error(500, "Internal server error");
        }

        // Step 9: Build response
        Map<String, Object> detail = new HashMap<>();
        detail.put("createdAt", createdAt);
        detail.put("totalPrice", totalPrice.doubleValue());
        detail.put("items", responseItems);

        Map<String, Object> responseBody = new HashMap<>();
        responseBody.put("saleId", saleId);
        responseBody.put("createdAt", createdAt);
        responseBody.put("totalPrice", totalPrice.doubleValue());
        responseBody.put("detail", detail);

        return ResponseBuilder.success(201, responseBody);
    }

    /**
     * Atomically increments the sale counter in DynamoDB and returns the next
     * consecutive sale ID formatted as "V-000001", "V-000002", etc.
     *
     * Uses a dedicated counter item: { saleId: "__counter__", value: N }
     * The ADD operation is atomic, so concurrent Lambda invocations never get the same number.
     */
    private String getNextSaleId() {
        String tableName = System.getenv("SALES_TABLE_NAME");

        UpdateItemRequest request = UpdateItemRequest.builder()
                .tableName(tableName)
                .key(Map.of("saleId", AttributeValue.builder().s("__counter__").build()))
                .updateExpression("ADD #v :inc")
                .expressionAttributeNames(Map.of("#v", "value"))
                .expressionAttributeValues(Map.of(":inc", AttributeValue.builder().n("1").build()))
                .returnValues(ReturnValue.UPDATED_NEW)
                .build();

        UpdateItemResponse response = dynamoDbClient.updateItem(request);
        long counter = Long.parseLong(response.attributes().get("value").n());
        return String.format("V-%06d", counter);
    }

    /**
     * Parses the raw JSON body string into a Map.
     * Returns null if the body is null, blank, or invalid JSON.
     */
    private Map<String, Object> parseBody(String rawBody) {
        if (rawBody == null || rawBody.isBlank()) {
            return null;
        }
        try {
            return OBJECT_MAPPER.readValue(rawBody, new TypeReference<Map<String, Object>>() {});
        } catch (Exception e) {
            return null;
        }
    }
}
