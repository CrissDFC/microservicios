# Requirements Document

## Introduction

This document defines the requirements for a serverless REST API deployed on AWS. The system exposes two HTTP endpoints through API Gateway, each backed by a Lambda function that interacts with DynamoDB. The first endpoint registers new products into a products table, and the second registers sales transactions into a sales table. The infrastructure is defined as code (IaC) using AWS SAM, making it suitable for educational and reproducible deployments.

## Glossary

- **API_Gateway**: The AWS API Gateway service that receives HTTP requests and routes them to the appropriate Lambda function.
- **Lambda**: The AWS Lambda function that processes incoming requests and performs business logic.
- **DynamoDB**: The AWS DynamoDB NoSQL database service used to persist products and sales data.
- **Products_Table**: The DynamoDB table that stores product records.
- **Sales_Table**: The DynamoDB table that stores sales transaction records.
- **SAM**: AWS Serverless Application Model — an IaC framework for defining serverless resources using a YAML template.
- **Product**: A record containing a unique identifier, name, price, and stock quantity.
- **Sale**: A record containing a unique identifier, product reference, quantity sold, total price, and timestamp.
- **Request_Body**: The JSON payload sent by the client in the HTTP POST request.
- **Response**: The HTTP response returned by the API to the client.
- **UUID v4**: A randomly generated universally unique identifier in the format `xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx`.

---

## Requirements

### Requirement 1: Register a Product

**User Story:** As a store manager, I want to register a new product via an HTTP POST request, so that the product catalog is persisted in DynamoDB and available for future sales.

#### Acceptance Criteria

1. WHEN a POST request is sent to `/products` with a valid Request_Body containing `name` (non-empty string, max 200 characters), `price` (number between 0.01 and 999,999,999.99 with up to 2 decimal places), and `stock` (non-negative integer between 0 and 999,999), THE Lambda SHALL generate a UUID v4 `productId`, store the product record in the Products_Table, and return an HTTP 201 response with a JSON body containing `productId`, `name`, `price`, and `stock`.
2. WHEN a POST request is sent to `/products` with a Request_Body missing any required field (`name`, `price`, or `stock`), THE Lambda SHALL return an HTTP 400 response with a JSON body containing an `error` field that names the missing field (e.g., `"error": "Missing required field: name"`).
3. WHEN a POST request is sent to `/products` with a `price` value that is not a number, is less than 0.01, exceeds 999,999,999.99, or has more than 2 decimal places, THE Lambda SHALL return an HTTP 400 response with a JSON body containing `"error": "price must be a positive number with up to 2 decimal places"`.
4. WHEN a POST request is sent to `/products` with a `stock` value that is not an integer, is negative, or exceeds 999,999, THE Lambda SHALL return an HTTP 400 response with a JSON body containing `"error": "stock must be a non-negative integer not exceeding 999999"`.
5. WHEN a POST request is sent to `/products` with a `name` value that is an empty string or contains only whitespace characters, THE Lambda SHALL return an HTTP 400 response with a JSON body containing `"error": "name must be a non-empty string"`.
6. IF the Products_Table write operation fails due to a DynamoDB service error, THEN THE Lambda SHALL return an HTTP 500 response with a JSON body containing `"error": "Internal server error"` and SHALL NOT persist any partial data to the Products_Table.

---

### Requirement 2: Register a Sale

**User Story:** As a cashier, I want to register a new sale via an HTTP POST request, so that the transaction is recorded in DynamoDB for reporting and inventory tracking.

#### Acceptance Criteria

1. WHEN a POST request is sent to `/sales` with a valid Request_Body containing `productId` (non-empty string), `quantity` (positive integer between 1 and 9,999), and `unitPrice` (number between 0.01 and 999,999,999.99 with up to 2 decimal places), THE Lambda SHALL generate a UUID v4 `saleId`, compute `totalPrice` as `quantity * unitPrice` rounded to 2 decimal places, store the sale record in the Sales_Table with an ISO 8601 UTC timestamp in the `createdAt` field, and return an HTTP 201 response with a JSON body containing `saleId`, `productId`, `quantity`, `unitPrice`, `totalPrice`, and `createdAt`.
2. WHEN a POST request is sent to `/sales` with a Request_Body missing any required field (`productId`, `quantity`, or `unitPrice`), THE Lambda SHALL return an HTTP 400 response with a JSON body containing an `error` field that names the missing field (e.g., `"error": "Missing required field: productId"`).
3. WHEN a POST request is sent to `/sales` with a `quantity` value that is not an integer, is less than 1, or exceeds 9,999, THE Lambda SHALL return an HTTP 400 response with a JSON body containing `"error": "quantity must be a positive integer not exceeding 9999"`.
4. WHEN a POST request is sent to `/sales` with a `unitPrice` value that is not a number, is less than 0.01, exceeds 999,999,999.99, or has more than 2 decimal places, THE Lambda SHALL return an HTTP 400 response with a JSON body containing `"error": "unitPrice must be a positive number with up to 2 decimal places"`.
5. IF the Sales_Table write operation fails due to a DynamoDB service error, THEN THE Lambda SHALL return an HTTP 500 response with a JSON body containing `"error": "Internal server error"` and SHALL NOT persist any partial data to the Sales_Table.

---

### Requirement 3: API Gateway Configuration

**User Story:** As a developer, I want the API Gateway to route HTTP POST requests to the correct Lambda functions, so that each endpoint is independently handled.

#### Acceptance Criteria

1. THE API_Gateway SHALL expose a `/products` route that accepts only HTTP POST requests and forwards them to the product registration Lambda.
2. THE API_Gateway SHALL expose a `/sales` route that accepts only HTTP POST requests and forwards them to the sale registration Lambda.
3. WHEN a request is made to `/products` or `/sales` with an HTTP method other than POST, THE API_Gateway SHALL return an HTTP 405 response.
4. WHEN a request is made to a path other than `/products` or `/sales`, THE API_Gateway SHALL return an HTTP 404 response.
5. WHEN the Request_Body is present, THE API_Gateway SHALL pass the full Request_Body and request headers to the Lambda as a JSON event payload; WHEN the Request_Body is absent or empty, THE API_Gateway SHALL forward an empty JSON object `{}` as the body.
6. THE API_Gateway SHALL return the HTTP status code and body produced by the Lambda to the client without modification.
7. IF the Lambda invocation fails (e.g., function error, timeout), THEN THE API_Gateway SHALL return an HTTP 502 response to the client.

---

### Requirement 4: DynamoDB Tables

**User Story:** As a system architect, I want two separate DynamoDB tables for products and sales, so that data is logically separated and independently scalable.

#### Acceptance Criteria

1. THE Products_Table SHALL use `productId` (String type) as its partition key and SHALL NOT define a sort key.
2. THE Sales_Table SHALL use `saleId` (String type) as its partition key and SHALL NOT define a sort key.
3. THE Products_Table SHALL use PAY_PER_REQUEST billing mode.
4. THE Sales_Table SHALL use PAY_PER_REQUEST billing mode.
5. THE Lambda execution role SHALL have IAM permissions to perform `PutItem`, `GetItem`, `Query`, and `Scan` operations scoped exclusively to the Products_Table and the Sales_Table ARNs.

---

### Requirement 5: Infrastructure as Code (SAM)

**User Story:** As a student or developer, I want the entire infrastructure defined in a SAM template, so that the system can be deployed and torn down reproducibly with a single command.

#### Acceptance Criteria

1. THE SAM template SHALL define all AWS resources — API_Gateway, Lambda functions, Products_Table, and Sales_Table — in a single `template.yaml` file at the root of the project.
2. THE SAM template SHALL use environment variables to pass DynamoDB table names to the Lambda functions, so that no table name is hardcoded in the Lambda source code.
3. WHEN `sam deploy` is executed with valid AWS credentials targeting the `us-east-1` region, THE CloudFormation stack SHALL reach `CREATE_COMPLETE` or `UPDATE_COMPLETE` status without requiring any manual console intervention.
4. THE SAM template SHALL define a dedicated IAM execution role for the Lambda that grants only `dynamodb:PutItem`, `dynamodb:GetItem`, `dynamodb:Query`, and `dynamodb:Scan` on the Products_Table and Sales_Table ARNs, and no other permissions.
5. WHEN the CloudFormation stack reaches `CREATE_COMPLETE` or `UPDATE_COMPLETE` status, THE stack SHALL expose a named output `ApiBaseUrl` containing the full HTTPS base URL of the deployed API Gateway stage.
6. IF `sam deploy` fails for any reason, THEN CloudFormation SHALL automatically roll back the stack to its previous stable state and SHALL report the failure reason in the stack events log.

---

### Requirement 6: Response Format

**User Story:** As a client application developer, I want consistent JSON responses from all endpoints, so that I can reliably parse success and error responses.

#### Acceptance Criteria

1. THE Lambda SHALL include a `Content-Type: application/json` header in every HTTP response, regardless of status code.
2. WHEN a resource is successfully created (HTTP 201), THE Lambda SHALL return a JSON body containing at minimum the generated unique identifier (`productId` or `saleId`) and all fields that were persisted to DynamoDB.
3. WHEN a validation error occurs (HTTP 400), THE Lambda SHALL return a JSON body with a top-level `error` field (string) containing a human-readable description of the specific validation problem.
4. WHEN an internal server error occurs (HTTP 500), THE Lambda SHALL return a JSON body with a top-level `error` field containing the static string `"Internal server error"`, without exposing stack traces, DynamoDB error codes, or any other internal implementation details.
