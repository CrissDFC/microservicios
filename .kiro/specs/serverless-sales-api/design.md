# Design Document: Serverless Sales API

## Overview

The Serverless Sales API is a two-endpoint REST API deployed on AWS using a fully serverless architecture. It exposes `POST /products` and `POST /sales` routes through Amazon API Gateway (HTTP API v2), each backed by a dedicated AWS Lambda function written in **Java 21**. Persistence is handled by two independent Amazon DynamoDB tables. The entire infrastructure is defined as Infrastructure as Code (IaC) using AWS SAM (`template.yaml`), enabling reproducible deployments with a single `sam deploy` command.

**Key design decisions:**

- **Java 21 runtime** — LTS release with virtual threads support; well-supported by AWS Lambda.
- **Maven** — standard build tool for Java; SAM integrates natively via `sam build`.
- **One Lambda handler class per endpoint** — keeps each handler small and independently testable.
- **AWS SDK for Java v2** — `software.amazon.awssdk:dynamodb` for DynamoDB `PutItem` calls.
- **Jackson** (`com.fasterxml.jackson.core:jackson-databind`) — standard JSON parsing/serialization.
- **`java.util.UUID.randomUUID()`** — built-in UUID v4 generation, no external dependency needed.
- **`BigDecimal` for totalPrice** — avoids floating-point drift; `quantity * unitPrice` rounded to 2 decimal places using `HALF_UP`.
- **`Instant.now().toString()`** — produces ISO 8601 UTC timestamps natively.
- **Environment variables for table names** — injected by SAM at deploy time; read via `System.getenv()`.
- **PAY_PER_REQUEST DynamoDB billing** — eliminates capacity planning for variable or low-traffic workloads.

---

## Architecture

```mermaid
graph TD
    Client["HTTP Client"] -->|POST /products| APIGW["API Gateway (HTTP API v2)"]
    Client -->|POST /sales| APIGW
    APIGW -->|Lambda Proxy Integration| ProdLambda["RegisterProductHandler\n(Java 21)"]
    APIGW -->|Lambda Proxy Integration| SaleLambda["RegisterSaleHandler\n(Java 21)"]
    ProdLambda -->|PutItem| ProductsTable["DynamoDB\nProducts Table"]
    SaleLambda -->|PutItem| SalesTable["DynamoDB\nSales Table"]
    ProdLambda -.->|IAM Role| IAMRole["Lambda Execution Role\n(least-privilege)"]
    SaleLambda -.->|IAM Role| IAMRole
    IAMRole -->|PutItem/GetItem/Query/Scan| ProductsTable
    IAMRole -->|PutItem/GetItem/Query/Scan| SalesTable
```

**Request flow:**

1. Client sends `POST /products` or `POST /sales` with a JSON body.
2. API Gateway forwards the request as a Lambda Proxy event (`APIGatewayV2HTTPEvent`).
3. The handler parses and validates the JSON body using Jackson.
4. On success, the handler generates a UUID, builds the DynamoDB item, and calls `PutItem`.
5. The handler returns an `APIGatewayV2HTTPResponse` with status code, `Content-Type: application/json` header, and JSON body.
6. API Gateway passes the response back to the client without modification.

---

## Components and Interfaces

### API Gateway (HTTP API v2)

- **Routes:**
  - `POST /products` → `RegisterProductFunction`
  - `POST /sales` → `RegisterSaleFunction`
- **Integration:** Lambda Proxy — full event forwarded to handler.
- **Error handling:**
  - Wrong method on known route → HTTP 405
  - Unknown path → HTTP 404
  - Lambda invocation failure / timeout → HTTP 502

### RegisterProductHandler

| Attribute | Value |
|---|---|
| Runtime | java21 |
| Handler | `com.salesapi.handlers.RegisterProductHandler::handleRequest` |
| Memory | 512 MB |
| Timeout | 15 seconds |
| Environment | `PRODUCTS_TABLE_NAME` |

**Responsibilities:**
1. Receive `APIGatewayV2HTTPEvent`, parse `event.getBody()` with Jackson into a `Map<String, Object>`.
2. Validate `name`, `price`, `stock` in order; return HTTP 400 on first failure.
3. Generate `productId` via `UUID.randomUUID().toString()`.
4. Call `DynamoDbClient.putItem()` with the assembled attribute map.
5. Return HTTP 201 with the created product JSON, or HTTP 500 on DynamoDB error.

**Validation rules:**
- `name`: required, non-null, non-empty after trim, max 200 characters.
- `price`: required, numeric (parsed as `BigDecimal`), between 0.01 and 999,999,999.99, at most 2 decimal places.
- `stock`: required, integer, between 0 and 999,999.

### RegisterSaleHandler

| Attribute | Value |
|---|---|
| Runtime | java21 |
| Handler | `com.salesapi.handlers.RegisterSaleHandler::handleRequest` |
| Memory | 512 MB |
| Timeout | 15 seconds |
| Environment | `SALES_TABLE_NAME` |

**Responsibilities:**
1. Parse `event.getBody()` into `Map<String, Object>`.
2. Validate `productId`, `quantity`, `unitPrice` in order.
3. Generate `saleId` via `UUID.randomUUID().toString()`.
4. Compute `totalPrice = new BigDecimal(quantity).multiply(unitPrice).setScale(2, RoundingMode.HALF_UP)`.
5. Generate `createdAt` via `Instant.now().toString()`.
6. Call `DynamoDbClient.putItem()`.
7. Return HTTP 201 with the created sale JSON, or HTTP 500 on DynamoDB error.

**Validation rules:**
- `productId`: required, non-empty string.
- `quantity`: required, integer, between 1 and 9,999.
- `unitPrice`: required, numeric (`BigDecimal`), between 0.01 and 999,999,999.99, at most 2 decimal places.

### Shared Validator (`com.salesapi.utils.Validator`)

```java
public class Validator {
    public static ValidationResult validateName(Object value) { ... }
    public static ValidationResult validatePrice(Object value) { ... }
    public static ValidationResult validateStock(Object value) { ... }
    public static ValidationResult validateQuantity(Object value) { ... }
    public static ValidationResult validateUnitPrice(Object value) { ... }
    public static ValidationResult validateProductId(Object value) { ... }
}

public record ValidationResult(boolean valid, String error) {
    public static ValidationResult ok() { return new ValidationResult(true, null); }
    public static ValidationResult fail(String error) { return new ValidationResult(false, error); }
}
```

### Shared Response Builder (`com.salesapi.utils.ResponseBuilder`)

```java
public class ResponseBuilder {
    public static APIGatewayV2HTTPResponse success(int statusCode, Object body) { ... }
    public static APIGatewayV2HTTPResponse error(int statusCode, String message) { ... }
}
```

Both methods set `Content-Type: application/json` and serialize the body with Jackson.

---

## Data Models

### Product Item (DynamoDB — Products Table)

| Attribute | DynamoDB Type | Description |
|---|---|---|
| `productId` | String (PK) | UUID v4 |
| `name` | String | Product name (1–200 chars) |
| `price` | Number | Unit price (0.01–999,999,999.99) |
| `stock` | Number | Stock quantity (0–999,999) |

### Sale Item (DynamoDB — Sales Table)

| Attribute | DynamoDB Type | Description |
|---|---|---|
| `saleId` | String (PK) | UUID v4 |
| `productId` | String | Reference to a product |
| `quantity` | Number | Units sold (1–9,999) |
| `unitPrice` | Number | Price per unit at time of sale |
| `totalPrice` | Number | `quantity * unitPrice`, rounded to 2 decimal places |
| `createdAt` | String | ISO 8601 UTC timestamp |

### HTTP Request Body — POST /products

```json
{
  "name": "Laptop Pro 15",
  "price": 1299.99,
  "stock": 50
}
```

### HTTP Request Body — POST /sales

```json
{
  "productId": "a1b2c3d4-e5f6-4789-abcd-ef0123456789",
  "quantity": 3,
  "unitPrice": 1299.99
}
```

### HTTP Response — 201 Created (Product)

```json
{
  "productId": "a1b2c3d4-e5f6-4789-abcd-ef0123456789",
  "name": "Laptop Pro 15",
  "price": 1299.99,
  "stock": 50
}
```

### HTTP Response — 201 Created (Sale)

```json
{
  "saleId": "f1e2d3c4-b5a6-4789-fedc-ba9876543210",
  "productId": "a1b2c3d4-e5f6-4789-abcd-ef0123456789",
  "quantity": 3,
  "unitPrice": 1299.99,
  "totalPrice": 3899.97,
  "createdAt": "2024-01-15T10:30:00.000Z"
}
```

### HTTP Response — 400 Bad Request

```json
{ "error": "Missing required field: name" }
```

### HTTP Response — 500 Internal Server Error

```json
{ "error": "Internal server error" }
```

### SAM Template Resource Summary

```
template.yaml
├── Globals
│   └── Function: Runtime (java21), Timeout, MemorySize
├── Resources
│   ├── LambdaExecutionRole (AWS::IAM::Role)
│   ├── RegisterProductFunction (AWS::Serverless::Function)
│   │   └── Events: ProductsApi (HttpApi POST /products)
│   ├── RegisterSaleFunction (AWS::Serverless::Function)
│   │   └── Events: SalesApi (HttpApi POST /sales)
│   ├── ProductsTable (AWS::DynamoDB::Table)
│   └── SalesTable (AWS::DynamoDB::Table)
└── Outputs
    └── ApiBaseUrl
```

### Project Directory Structure

```
.
├── template.yaml
├── pom.xml
└── src/
    ├── main/
    │   └── java/com/salesapi/
    │       ├── handlers/
    │       │   ├── RegisterProductHandler.java
    │       │   └── RegisterSaleHandler.java
    │       └── utils/
    │           ├── Validator.java
    │           ├── ValidationResult.java
    │           └── ResponseBuilder.java
    └── test/
        └── java/com/salesapi/
            ├── handlers/
            │   ├── RegisterProductHandlerTest.java
            │   └── RegisterSaleHandlerTest.java
            └── utils/
                └── ValidatorTest.java
```

---

## Correctness Properties

The following properties are derived from the acceptance criteria and are verified with **jqwik** (property-based testing library for Java). DynamoDB calls are mocked with **Mockito**.

### Property 1: Product registration round-trip

*For any* valid `name` (non-empty, ≤200 chars), `price` (0.01–999,999,999.99, ≤2 decimal places), and `stock` (0–999,999), the handler SHALL return HTTP 201 with a body containing a UUID v4 `productId` and the exact submitted values.

**Validates: Requirements 1.1, 6.2**

### Property 2: Sale registration round-trip with correct totalPrice

*For any* valid `productId`, `quantity` (1–9,999), and `unitPrice` (0.01–999,999,999.99, ≤2 decimal places), the handler SHALL return HTTP 201 with `totalPrice = quantity * unitPrice` rounded to 2 decimal places (HALF_UP) and a valid ISO 8601 `createdAt`.

**Validates: Requirements 2.1, 6.2**

### Property 3: Missing required field returns 400 naming the absent field

*For any* subset of required fields that omits at least one, the handler SHALL return HTTP 400 with an `error` string containing the missing field name.

**Validates: Requirements 1.2, 2.2**

### Property 4: Invalid price rejected with correct message

*For any* invalid `price` value (non-numeric, < 0.01, > 999,999,999.99, or > 2 decimal places), the handler SHALL return HTTP 400 with `"error": "price must be a positive number with up to 2 decimal places"`.

**Validates: Requirements 1.3**

### Property 5: Invalid stock rejected with correct message

*For any* invalid `stock` value (non-integer, negative, or > 999,999), the handler SHALL return HTTP 400 with `"error": "stock must be a non-negative integer not exceeding 999999"`.

**Validates: Requirements 1.4**

### Property 6: Whitespace-only name rejected

*For any* string of only whitespace characters, the handler SHALL return HTTP 400 with `"error": "name must be a non-empty string"`.

**Validates: Requirements 1.5**

### Property 7: Invalid quantity rejected with correct message

*For any* invalid `quantity` (non-integer, < 1, or > 9,999), the handler SHALL return HTTP 400 with `"error": "quantity must be a positive integer not exceeding 9999"`.

**Validates: Requirements 2.3**

### Property 8: Invalid unitPrice rejected with correct message

*For any* invalid `unitPrice`, the handler SHALL return HTTP 400 with `"error": "unitPrice must be a positive number with up to 2 decimal places"`.

**Validates: Requirements 2.4**

### Property 9: Every response includes Content-Type: application/json

*For any* input to either handler, the response SHALL always include `Content-Type: application/json`.

**Validates: Requirements 6.1**

---

## Error Handling

- **Validation errors (400):** Fields checked in order; first failure returned immediately.
- **Null/malformed body:** Treated as empty map → triggers "Missing required field" 400.
- **DynamoDB errors (500):** Exception caught, logged via `System.err`, generic `"Internal server error"` returned. No internals exposed.
- **API Gateway-level:** Unknown path → 404, wrong method → 405, Lambda failure → 502.

---

## Testing Strategy

- **Unit tests:** JUnit 5 + Mockito — concrete examples, edge cases, DynamoDB failure paths.
- **Property-based tests:** jqwik — generates hundreds of inputs per property; DynamoDB mocked with Mockito.
- **Smoke tests:** Parse `template.yaml` in a JUnit test and assert resource structure.
- **Integration tests (post-deploy):** HTTP calls to the live `ApiBaseUrl` after `sam deploy`.
