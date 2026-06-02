# Implementation Plan: Serverless Sales API (Java)

## Overview

Implement a two-endpoint serverless REST API on AWS using Java 21 Lambda functions, DynamoDB, API Gateway (HTTP API v2), and AWS SAM for IaC. Build tool is Maven. The implementation follows a bottom-up approach: project setup → shared utilities → Lambda handlers → SAM template.

## Tasks

- [x] 1. Set up Java project structure
  - Create `pom.xml` with dependencies: `aws-lambda-java-core`, `aws-lambda-java-events`, `aws-sdk-java-v2` (DynamoDB), `jackson-databind`, and test deps: `junit-jupiter`, `mockito-core`, `jqwik`
  - Create directory layout: `src/main/java/com/salesapi/handlers/`, `src/main/java/com/salesapi/utils/`, `src/test/java/com/salesapi/handlers/`, `src/test/java/com/salesapi/utils/`
  - Verify `mvn compile` succeeds on an empty project
  - _Requirements: 5.1, 5.2_

- [x] 2. Implement shared utilities
  - [x] 2.1 Implement `ValidationResult` record and `Validator` class
    - `ValidationResult(boolean valid, String error)` with static factory methods `ok()` and `fail(String error)`
    - `Validator.validateName`, `validatePrice`, `validateStock`, `validateQuantity`, `validateUnitPrice`, `validateProductId` — each returns `ValidationResult` with exact error strings from requirements
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 2.2, 2.3, 2.4_

  - [x] 2.2 Implement `ResponseBuilder` class
    - `success(int statusCode, Object body)` and `error(int statusCode, String message)` — both return `APIGatewayV2HTTPResponse` with `Content-Type: application/json` header and Jackson-serialized body
    - _Requirements: 6.1, 6.2, 6.3, 6.4_

  - [x]* 2.3 Write property tests for `Validator` (Properties 4–8)
    - **Property 4:** Invalid price → correct error message. Validates: Req 1.3
    - **Property 5:** Invalid stock → correct error message. Validates: Req 1.4
    - **Property 6:** Whitespace-only name → `"name must be a non-empty string"`. Validates: Req 1.5
    - **Property 7:** Invalid quantity → correct error message. Validates: Req 2.3
    - **Property 8:** Invalid unitPrice → correct error message. Validates: Req 2.4
    - Use jqwik `@Property` with `@ForAll` arbitraries
    - File: `src/test/java/com/salesapi/utils/ValidatorTest.java`

  - [x]* 2.4 Write property test for `ResponseBuilder` Content-Type (Property 9 — partial)
    - **Property 9:** Every response includes `Content-Type: application/json`. Validates: Req 6.1
    - File: `src/test/java/com/salesapi/utils/ResponseBuilderTest.java`

- [x] 3. Implement `RegisterProductHandler`
  - [x] 3.1 Implement handler class
    - Class: `com.salesapi.handlers.RegisterProductHandler implements RequestHandler<APIGatewayV2HTTPEvent, APIGatewayV2HTTPResponse>`
    - Parse `event.getBody()` with Jackson into `Map<String, Object>`; treat null/invalid JSON as empty map
    - Validate `name` → `price` → `stock` in order; return first 400 error
    - Generate `productId = UUID.randomUUID().toString()`
    - Call `DynamoDbClient.putItem()` with table name from `System.getenv("PRODUCTS_TABLE_NAME")`
    - Return HTTP 201 with `{productId, name, price, stock}` or HTTP 500 on DynamoDB exception
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 6.1, 6.2, 6.3, 6.4_

  - [x]* 3.2 Write property test for product round-trip (Property 1)
    - **Property 1:** Valid input → HTTP 201, UUID v4 productId, echoed fields. Validates: Req 1.1, 6.2
    - Mock `DynamoDbClient` with Mockito
    - File: `src/test/java/com/salesapi/handlers/RegisterProductHandlerTest.java`

  - [x]* 3.3 Write property test for missing required field — product (Property 3)
    - **Property 3:** Any subset of required fields omitted → HTTP 400 with field name in error. Validates: Req 1.2
    - File: `src/test/java/com/salesapi/handlers/RegisterProductHandlerTest.java`

  - [x]* 3.4 Write unit tests for `RegisterProductHandler`
    - DynamoDB failure → HTTP 500 `"Internal server error"` (Req 1.6)
    - Null body → HTTP 400 missing `name` (Req 1.2)
    - Exact error messages for each validation rule (Req 1.3, 1.4, 1.5)
    - File: `src/test/java/com/salesapi/handlers/RegisterProductHandlerTest.java`

- [x] 4. Checkpoint — Ensure all product tests pass
  - Run `mvn test` and confirm all tests for product handler pass

- [x] 5. Implement `RegisterSaleHandler`
  - [x] 5.1 Implement handler class
    - Class: `com.salesapi.handlers.RegisterSaleHandler implements RequestHandler<APIGatewayV2HTTPEvent, APIGatewayV2HTTPResponse>`
    - Parse body, validate `productId` → `quantity` → `unitPrice` in order
    - Generate `saleId = UUID.randomUUID().toString()`
    - Compute `totalPrice` using `BigDecimal` with `RoundingMode.HALF_UP` to 2 decimal places
    - Generate `createdAt = Instant.now().toString()`
    - Call `DynamoDbClient.putItem()` with table name from `System.getenv("SALES_TABLE_NAME")`
    - Return HTTP 201 with `{saleId, productId, quantity, unitPrice, totalPrice, createdAt}` or HTTP 500
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 6.1, 6.2, 6.3, 6.4_

  - [x]* 5.2 Write property test for sale round-trip with totalPrice (Property 2)
    - **Property 2:** Valid input → HTTP 201, UUID v4 saleId, correct totalPrice, valid ISO 8601 createdAt. Validates: Req 2.1, 6.2
    - File: `src/test/java/com/salesapi/handlers/RegisterSaleHandlerTest.java`

  - [x]* 5.3 Write property test for missing required field — sale (Property 3)
    - **Property 3:** Any subset of required fields omitted → HTTP 400 with field name in error. Validates: Req 2.2
    - File: `src/test/java/com/salesapi/handlers/RegisterSaleHandlerTest.java`

  - [x]* 5.4 Write unit tests for `RegisterSaleHandler`
    - DynamoDB failure → HTTP 500 (Req 2.5)
    - Null body → HTTP 400 missing `productId` (Req 2.2)
    - `totalPrice` for known values: `3 * 1299.99 = 3899.97` (Req 2.1)
    - `createdAt` is valid ISO 8601 (Req 2.1)
    - File: `src/test/java/com/salesapi/handlers/RegisterSaleHandlerTest.java`

- [x] 6. Checkpoint — Ensure all sale tests pass
  - Run `mvn test` and confirm all tests pass

- [x] 7. Write SAM template (`template.yaml`)
  - [x] 7.1 Define all AWS resources
    - `Globals`: `java21` runtime, 15s timeout, 512 MB memory
    - `LambdaExecutionRole`: least-privilege IAM role with `dynamodb:PutItem`, `dynamodb:GetItem`, `dynamodb:Query`, `dynamodb:Scan` scoped to `ProductsTable` and `SalesTable` ARNs
    - `RegisterProductFunction`: handler `com.salesapi.handlers.RegisterProductHandler::handleRequest`, `CodeUri: .`, env var `PRODUCTS_TABLE_NAME: !Ref ProductsTable`, event `POST /products`
    - `RegisterSaleFunction`: handler `com.salesapi.handlers.RegisterSaleHandler::handleRequest`, env var `SALES_TABLE_NAME: !Ref SalesTable`, event `POST /sales`
    - `ProductsTable`: PK `productId` (String), `PAY_PER_REQUEST`
    - `SalesTable`: PK `saleId` (String), `PAY_PER_REQUEST`
    - `Outputs`: `ApiBaseUrl`
    - _Requirements: 3.1–3.7, 4.1–4.5, 5.1–5.6_

  - [x]* 7.2 Write smoke tests for SAM template structure
    - Parse `template.yaml` with SnakeYAML in a JUnit test; assert all resources, key schemas, IAM actions, env vars, and outputs
    - File: `src/test/java/com/salesapi/TemplateStructureTest.java`

- [x] 8. Final checkpoint — Ensure all tests pass and project builds
  - Run `mvn test` — all tests green
  - Run `sam validate` — template valid

## Notes

- Tasks marked with `*` are optional property/unit tests; non-optional tasks are the minimum for a working system
- `DynamoDbClient` is injected via constructor for testability (Mockito mock in tests, real client in Lambda)
- `BigDecimal` is used throughout for monetary values to avoid floating-point issues
- Lambda memory set to 512 MB to reduce JVM cold-start latency
- The fat JAR is built by Maven Shade Plugin (`mvn package`) and referenced by SAM as `CodeUri: .`

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "2.2"] },
    { "id": 2, "tasks": ["2.3", "2.4", "3.1", "5.1"] },
    { "id": 3, "tasks": ["3.2", "3.3", "3.4", "5.2", "5.3", "5.4"] },
    { "id": 4, "tasks": ["4. Checkpoint", "6. Checkpoint"] },
    { "id": 5, "tasks": ["7.1"] },
    { "id": 6, "tasks": ["7.2", "8. Final checkpoint"] }
  ]
}
```
