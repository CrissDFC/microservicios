package com.salesapi.handlers;

import com.amazonaws.services.lambda.runtime.Context;
import com.amazonaws.services.lambda.runtime.RequestHandler;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPEvent;
import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPResponse;
import com.salesapi.utils.ResponseBuilder;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.ScanRequest;
import software.amazon.awssdk.services.dynamodb.model.ScanResponse;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * AWS Lambda handler for GET /sales.
 * Returns all sales from the SalesTable, sorted by createdAt descending.
 * Excludes the internal __counter__ item.
 */
public class GetSalesHandler implements RequestHandler<APIGatewayV2HTTPEvent, APIGatewayV2HTTPResponse> {

    private final DynamoDbClient dynamoDbClient;

    public GetSalesHandler() {
        this.dynamoDbClient = DynamoDbClient.create();
    }

    public GetSalesHandler(DynamoDbClient dynamoDbClient) {
        this.dynamoDbClient = dynamoDbClient;
    }

    @Override
    public APIGatewayV2HTTPResponse handleRequest(APIGatewayV2HTTPEvent event, Context context) {
        String tableName = System.getenv("SALES_TABLE_NAME");

        try {
            ScanRequest scanRequest = ScanRequest.builder()
                    .tableName(tableName)
                    .filterExpression("saleId <> :counter")
                    .expressionAttributeValues(
                            Map.of(":counter", AttributeValue.builder().s("__counter__").build())
                    )
                    .build();

            ScanResponse scanResponse = dynamoDbClient.scan(scanRequest);

            List<Map<String, Object>> sales = new ArrayList<>();

            for (Map<String, AttributeValue> item : scanResponse.items()) {
                Map<String, Object> sale = mapSaleItem(item);
                sales.add(sale);
            }

            // Sort by createdAt descending (newest first)
            sales.sort((a, b) -> {
                String dateA = getDetailString(a, "createdAt");
                String dateB = getDetailString(b, "createdAt");
                return dateB.compareTo(dateA);
            });

            return ResponseBuilder.success(200, sales);

        } catch (Exception e) {
            System.err.println("DynamoDB error: " + e.getMessage());
            return ResponseBuilder.error(500, "Internal server error");
        }
    }

    /**
     * Maps a raw DynamoDB sale item to a plain Java map matching the SaleResponse shape:
     * { saleId, createdAt, totalPrice, detail: { createdAt, totalPrice, items: [...] } }
     */
    private Map<String, Object> mapSaleItem(Map<String, AttributeValue> item) {
        Map<String, Object> sale = new HashMap<>();
        sale.put("saleId", item.get("saleId").s());

        // Extract detail map
        AttributeValue detailAttr = item.get("detail");
        Map<String, Object> detail = new HashMap<>();

        if (detailAttr != null && detailAttr.m() != null) {
            Map<String, AttributeValue> detailMap = detailAttr.m();

            String createdAt = detailMap.containsKey("createdAt") ? detailMap.get("createdAt").s() : "";
            double totalPrice = detailMap.containsKey("totalPrice")
                    ? Double.parseDouble(detailMap.get("totalPrice").n()) : 0.0;

            detail.put("createdAt", createdAt);
            detail.put("totalPrice", totalPrice);

            // Map items list
            List<Map<String, Object>> items = new ArrayList<>();
            if (detailMap.containsKey("items") && detailMap.get("items").l() != null) {
                for (AttributeValue itemAttr : detailMap.get("items").l()) {
                    Map<String, AttributeValue> itemMap = itemAttr.m();
                    Map<String, Object> saleItem = new HashMap<>();
                    saleItem.put("productId", itemMap.containsKey("productId") ? itemMap.get("productId").s() : "");
                    saleItem.put("quantity", itemMap.containsKey("quantity")
                            ? Long.parseLong(itemMap.get("quantity").n()) : 0);
                    saleItem.put("unitPrice", itemMap.containsKey("unitPrice")
                            ? Double.parseDouble(itemMap.get("unitPrice").n()) : 0.0);
                    saleItem.put("subtotal", itemMap.containsKey("subtotal")
                            ? Double.parseDouble(itemMap.get("subtotal").n()) : 0.0);
                    items.add(saleItem);
                }
            }
            detail.put("items", items);

            sale.put("createdAt", createdAt);
            sale.put("totalPrice", totalPrice);
        }

        sale.put("detail", detail);
        return sale;
    }

    @SuppressWarnings("unchecked")
    private String getDetailString(Map<String, Object> sale, String key) {
        Object detail = sale.get("detail");
        if (detail instanceof Map) {
            Object val = ((Map<String, Object>) detail).get(key);
            if (val instanceof String) return (String) val;
        }
        return "";
    }
}
