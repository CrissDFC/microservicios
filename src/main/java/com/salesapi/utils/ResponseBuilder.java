package com.salesapi.utils;

import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPResponse;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.Map;

/**
 * Utility class for building consistent API Gateway HTTP responses.
 * All responses include Content-Type: application/json header.
 *
 * Validates: Requirements 6.1, 6.2, 6.3, 6.4
 */
public class ResponseBuilder {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    /**
     * Builds a successful response with the given status code and body serialized as JSON.
     *
     * @param statusCode HTTP status code (e.g. 201)
     * @param body       Object to serialize as the response body
     * @return APIGatewayV2HTTPResponse with Content-Type: application/json
     */
    public static APIGatewayV2HTTPResponse success(int statusCode, Object body) {
        try {
            String json = OBJECT_MAPPER.writeValueAsString(body);
            return APIGatewayV2HTTPResponse.builder()
                    .withStatusCode(statusCode)
                    .withHeaders(Map.of("Content-Type", "application/json"))
                    .withBody(json)
                    .build();
        } catch (JsonProcessingException e) {
            throw new RuntimeException("Failed to serialize response body", e);
        }
    }

    /**
     * Builds an error response with the given status code and error message.
     *
     * @param statusCode HTTP status code (e.g. 400, 500)
     * @param message    Human-readable error description
     * @return APIGatewayV2HTTPResponse with Content-Type: application/json and {"error": message}
     */
    public static APIGatewayV2HTTPResponse error(int statusCode, String message) {
        try {
            String json = OBJECT_MAPPER.writeValueAsString(Map.of("error", message));
            return APIGatewayV2HTTPResponse.builder()
                    .withStatusCode(statusCode)
                    .withHeaders(Map.of("Content-Type", "application/json"))
                    .withBody(json)
                    .build();
        } catch (JsonProcessingException e) {
            throw new RuntimeException("Failed to serialize error response", e);
        }
    }
}
