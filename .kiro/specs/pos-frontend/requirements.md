# Requirements Document

## Introduction

This document defines the requirements for the frontend of a Point of Sale (POS) system that consumes the existing serverless API deployed on AWS Lambda. The system allows cashiers to search for products by code or name, add products to a sale cart, and confirm transactions. The interface is optimized for fast keyboard operation, with complementary mouse support.

The current backend exposes only `POST /products` and `POST /sales`. Since no product search endpoint exists, this spec includes extending the backend with a new `GET /products/search` endpoint to support search by code and by name.

This document also covers three additional scopes:

1. **Product Registration from the Frontend** — The POS interface must allow cashiers and administrators to register new products directly through the frontend by calling the existing `POST /products` endpoint.
2. **Non-Relational Sales Table Redesign** — The `SalesTable` in DynamoDB must be restructured so that each sale is stored as a single item with a `detail` map attribute containing all sale information, replacing the current one-row-per-item model. The `RegisterSaleHandler` must be updated to accept the full cart in a single `POST /sales` call.
3. **Infrastructure Deployment and Real Consumption** — The infrastructure must be deployable via `sam build && sam deploy`, the frontend must be configured to consume the real API Gateway URL, and the build and deploy process must be documented.

## Glossary

- **POS_App**: The frontend application of the Point of Sale system.
- **Cajero**: The operator user of the POS system (primary role).
- **Producto**: An item registered in the backend with fields `productId`, `name`, `price`, and `stock`.
- **Carrito**: The temporary list of selected items for an ongoing sale, managed in memory by the POS_App.
- **Item_Carrito**: An entry in the Carrito containing a Producto, the selected quantity, and the calculated subtotal.
- **Venta**: A transaction registered in the backend via `POST /sales`, producing a `saleId`, `totalPrice`, and `createdAt`.
- **Búsqueda**: The action of querying products from the backend by exact `productId` or by name fragment.
- **API_Backend**: The serverless REST API deployed on AWS API Gateway (HTTP API v2) with endpoints `POST /products`, `POST /sales`, and `GET /products/search`.
- **Search_Lambda**: The new Lambda function implementing the `GET /products/search` endpoint.
- **Ticket**: The visual summary of the confirmed Venta shown to the Cajero after successful registration.
- **Atajo_Teclado**: A key combination that executes an action without requiring mouse use.
- **Admin**: An operator with administrative privileges who can register new products in addition to processing sales.
- **Venta_Detail**: A DynamoDB Map attribute stored within a single `SalesTable` item that contains all sale information: `createdAt`, `totalPrice`, and the list of sold items with their `productId`, `quantity`, `unitPrice`, and `subtotal`.
- **SAM**: AWS Serverless Application Model — the framework used to define, build, and deploy the serverless infrastructure via `template.yaml`.
- **API_Gateway_URL**: The base URL of the deployed API Gateway, available in the `Outputs` section of the SAM stack after deployment.

---

## Requirements

### Requirement 1: Product Search

**User Story:** As a cashier, I want to search for products by code or name, so that I can add them to the cart without navigating a full catalog.

#### Acceptance Criteria

1. WHEN the Cajero enters a term of at least 1 character in the search field and presses Enter or the search button, THE POS_App SHALL send a request to `GET /products/search` with the term as the query parameter `q`.
2. WHEN the API_Backend returns search results, THE POS_App SHALL display the list of found products showing `productId`, `name`, `price`, and available `stock` for each result.
3. WHEN the search returns exactly one result, THE POS_App SHALL automatically select that product and move focus to the quantity field.
4. WHEN the search returns zero results, THE POS_App SHALL display a "no products found" message and keep focus on the search field without clearing the search term.
5. WHEN the search returns more than one result, THE POS_App SHALL display the result list and allow the Cajero to select one using keyboard (arrow keys + Enter) or mouse click.
6. IF the search request fails due to a network error or HTTP 5xx response, THEN THE POS_App SHALL display an error message indicating the search failed and SHALL NOT clear the search term.
7. THE POS_App SHALL initiate a search only on explicit Cajero action (Enter or search button click), and SHALL NOT perform automatic searches while the Cajero types.
8. IF the Cajero attempts to submit the search field while it is empty, THEN THE POS_App SHALL NOT send a request to the API_Backend and SHALL display a message indicating a search term is required.

### Requirement 2: Cart Management

**User Story:** As a cashier, I want to add products to the cart, modify quantities, and remove items, so that I can prepare the sale before confirming it.

#### Acceptance Criteria

1. WHEN the Cajero selects a product and confirms the quantity, THE POS_App SHALL add an Item_Carrito to the Carrito with the selected product, the indicated quantity, and the subtotal calculated as `quantity * price`.
2. WHEN the Cajero adds a product that already exists in the Carrito, IF the resulting total quantity would not exceed 9,999, THEN THE POS_App SHALL increment the quantity of the existing Item_Carrito instead of creating a duplicate entry; IF the resulting total quantity would exceed 9,999, THEN THE POS_App SHALL display the quantity validation error and SHALL NOT modify the Item_Carrito.
3. WHILE the Carrito contains at least one Item_Carrito, THE POS_App SHALL display the accumulated sale total calculated as the sum of all item subtotals; WHEN the Carrito becomes empty, THE POS_App SHALL hide the accumulated total.
4. WHEN the Cajero removes an Item_Carrito from the Carrito, THE POS_App SHALL remove that item and recalculate the accumulated total.
5. WHEN the Cajero modifies the quantity of an existing Item_Carrito to an integer value between 1 and 9,999 inclusive, THE POS_App SHALL update the subtotal of that item and recalculate the accumulated total.
6. IF the Cajero enters a quantity that is less than 1, greater than 9,999, a non-integer number (e.g., decimal), or a non-numeric string, THEN THE POS_App SHALL display the message "La cantidad debe ser un número entero entre 1 y 9999" and SHALL NOT add or modify the Item_Carrito.
7. WHEN the Cajero presses the clear cart Atajo_Teclado (F8), THE POS_App SHALL empty the Carrito and return focus to the search field.

### Requirement 3: Sale Confirmation

**User Story:** As a cashier, I want to confirm the sale of the full cart, so that each transaction is registered in the backend and I receive a receipt.

#### Acceptance Criteria

1. WHEN the Cajero presses the confirm sale Atajo_Teclado (F12) or the confirm button, THE POS_App SHALL send one `POST /sales` request per Item_Carrito in the Carrito, with the fields `productId`, `quantity`, and `unitPrice` for each item.
2. WHEN all `POST /sales` requests respond with HTTP 201, THE POS_App SHALL display the Ticket showing the `saleId` for each item, the sale total, and the transaction date/time in ISO 8601 format, and SHALL empty the Carrito.
3. WHILE the Cajero has not confirmed the sale, THE POS_App SHALL keep the Carrito in memory without sending it to the backend.
4. IF any `POST /sales` request responds with HTTP 400, HTTP 500, a network error, or a timeout, THEN THE POS_App SHALL display an error message indicating the sale could not be registered and SHALL NOT empty the Carrito.
5. IF some `POST /sales` requests succeed (HTTP 201) and others fail, THEN THE POS_App SHALL display an error message identifying which items failed, SHALL NOT empty the Carrito, and SHALL allow the Cajero to retry.
6. WHILE a sale confirmation is in progress, THE POS_App SHALL disable the confirm button and the F12 Atajo_Teclado to prevent duplicate submissions.
7. WHEN the Carrito is empty, THE POS_App SHALL disable the confirm sale button and the F12 Atajo_Teclado.

### Requirement 4: Keyboard Operation

**User Story:** As a cashier, I want to operate the POS system primarily with the keyboard, so that I can process sales quickly and efficiently without relying on the mouse.

#### Acceptance Criteria

1. THE POS_App SHALL assign the following global Atajos_Teclado: F2 to move focus to the search field; F12 to confirm sale; F8 to clear the cart; Escape to close the search result list if it is open, or to clear the focused field if no result list is open.
2. WHEN the Cajero presses Tab from the search field and the Carrito is empty, THE POS_App SHALL move focus in the order: search → quantity → add button → confirm button; WHEN the Carrito has items, THE POS_App SHALL move focus in the order: search → quantity → add button → first cart item → confirm button.
3. WHEN the Cajero presses Enter in the search field, THE POS_App SHALL execute the search.
4. WHEN the Cajero presses Enter in the quantity field with a valid integer value between 1 and 9,999 inclusive, THE POS_App SHALL add the product to the Carrito and return focus to the search field.
5. WHEN the Cajero presses the up or down arrow keys over the search result list, THE POS_App SHALL move the selection among the visible results; WHEN the selection is at the first result and the up arrow is pressed, or at the last result and the down arrow is pressed, THE POS_App SHALL keep the selection at the boundary without wrapping.
6. WHEN the Cajero presses Delete or Supr on a selected Item_Carrito in the Carrito, THE POS_App SHALL immediately remove that item from the Carrito without requiring additional confirmation.
7. THE POS_App SHALL display the available Atajos_Teclado in a help bar visible at the bottom of the screen at all times.
8. IF the Cajero presses Enter in the quantity field with an invalid value, THEN THE POS_App SHALL display the quantity validation error message, retain focus on the quantity field, and SHALL NOT add the item to the Carrito.

### Requirement 5: Backend Extension — Search Endpoint

**User Story:** As a developer, I want a `GET /products/search` endpoint in the backend, so that the POS frontend can search for products by exact code or by name fragment.

#### Acceptance Criteria

1. THE API_Backend SHALL expose the endpoint `GET /products/search` accepting the query parameter `q` (string, required, minimum 1 character, maximum 100 characters).
2. WHEN a `GET /products/search?q={term}` request is received, THE Search_Lambda SHALL first attempt an exact match against `productId`; IF an exact match is found, THE Search_Lambda SHALL return HTTP 200 with a JSON array containing only that product; IF no exact match is found, THE Search_Lambda SHALL fall back to a case-insensitive name fragment search.
3. WHEN the name fragment search finds matching products, THE Search_Lambda SHALL return HTTP 200 with a JSON array of all products whose `name` contains the fragment, ordered alphabetically by `name` ascending, limited to a maximum of 20 results.
4. WHEN neither the exact `productId` match nor the name fragment search finds any product, THE Search_Lambda SHALL return HTTP 200 with an empty JSON array `[]`.
5. IF the parameter `q` is absent or is an empty string, THEN THE Search_Lambda SHALL return HTTP 400 with a JSON body containing an error description indicating the search parameter is required.
6. IF the parameter `q` exceeds 100 characters, THEN THE Search_Lambda SHALL return HTTP 400 with a JSON body containing an error description indicating the maximum length was exceeded.
7. IF the DynamoDB query operation fails, THEN THE Search_Lambda SHALL return HTTP 500 with a JSON body containing a generic internal error description.

### Requirement 6: POS User Interface

**User Story:** As a cashier, I want a clear, speed-oriented visual interface, so that I can process sales without distractions or unnecessary steps.

#### Acceptance Criteria

1. THE POS_App SHALL organize the main screen into three zones: search zone (top), cart zone (center), and totals and actions zone (bottom).
2. WHILE the POS_App is active, THE POS_App SHALL display the business name and the current date/time in the header, updating the time display every minute.
3. WHILE the Carrito is empty, THE POS_App SHALL display a message in the cart zone indicating the cart is empty and prompting the Cajero to search for a product.
4. WHILE the Carrito contains at least one Item_Carrito, THE POS_App SHALL display each Item_Carrito in columns in the following order: product name, `productId`, quantity, unit price, and subtotal; numeric values SHALL be right-aligned.
5. WHILE the Carrito contains at least one Item_Carrito, THE POS_App SHALL display the accumulated sale total with a currency symbol and 2 decimal places in the totals zone.
6. WHEN the Cajero successfully confirms a sale, THE POS_App SHALL display the Ticket in a modal or panel showing: business name, transaction date/time, a list of items with name, quantity, and subtotal for each, and the sale total; the Ticket SHALL remain visible for at least 3 seconds before the Cajero can close it.
7. THE POS_App SHALL be responsive and all three zones SHALL be visible and usable without horizontal scrolling on screens with a minimum resolution of 1024×768 pixels.

### Requirement 7: Error Handling and Connectivity

**User Story:** As a cashier, I want the system to clearly inform me when there is a connection problem or server error, so that I know when I can continue operating.

#### Acceptance Criteria

1. IF the POS_App cannot establish a connection with the API_Backend at startup, THEN THE POS_App SHALL display a connectivity error banner at the top of the screen indicating the server is unreachable.
2. WHEN the POS_App receives a successful response from the API_Backend after a connectivity failure, THE POS_App SHALL hide the connectivity error banner within 2 seconds.
3. IF a request to the API_Backend exceeds 10 seconds without a response, THEN THE POS_App SHALL cancel the request and display a message indicating the request timed out and the Cajero should try again.
4. WHILE a request to the API_Backend is active, THE POS_App SHALL display a loading indicator (spinner or progress bar) visible to the Cajero; WHEN the request completes or is cancelled, THE POS_App SHALL hide the loading indicator.
5. IF the Cajero attempts to confirm a sale while a search request is in progress, THEN THE POS_App SHALL wait for the search request to complete before processing the sale confirmation.
6. IF the blocking search request in criterion 5 fails or times out, THEN THE POS_App SHALL display the appropriate error message for the search failure and SHALL allow the Cajero to proceed with the sale confirmation using the current cart contents.

### Requirement 8: Product Registration from the Frontend

**User Story:** As an Admin, I want to register new products directly from the POS interface, so that I can add inventory without accessing the backend directly.

#### Acceptance Criteria

1. THE POS_App SHALL provide a dedicated section or modal accessible to the Admin for registering new products.
2. WHEN the Admin opens the product registration form, THE POS_App SHALL display input fields for `name` (string), `price` (decimal number), and `stock` (integer).
3. WHEN the Admin submits the product registration form with valid values, THE POS_App SHALL send a `POST /products` request to the API_Backend with the fields `name`, `price`, and `stock` in the request body.
4. WHEN the API_Backend responds with HTTP 201 to the `POST /products` request, THE POS_App SHALL display a success confirmation message and SHALL clear the registration form fields.
5. IF the API_Backend responds with HTTP 400 to the `POST /products` request, THEN THE POS_App SHALL display the error description returned by the API_Backend and SHALL NOT clear the registration form fields.
6. IF the `POST /products` request fails due to a network error, HTTP 5xx response, or timeout exceeding 10 seconds, THEN THE POS_App SHALL display an error message indicating the product could not be registered and SHALL NOT clear the registration form fields.
7. IF the Admin submits the product registration form with a `name` that is empty or contains only whitespace, THEN THE POS_App SHALL NOT send a request to the API_Backend and SHALL display a validation message indicating the name is required.
8. IF the Admin submits the product registration form with a `price` that is not a positive number with at most 2 decimal places, THEN THE POS_App SHALL NOT send a request to the API_Backend and SHALL display a validation message indicating the price must be a positive number.
9. IF the Admin submits the product registration form with a `stock` that is not a non-negative integer, THEN THE POS_App SHALL NOT send a request to the API_Backend and SHALL display a validation message indicating the stock must be a non-negative integer.

### Requirement 9: Non-Relational Sales Model (Backend Change)

**User Story:** As a developer, I want each sale to be stored as a single DynamoDB item with a structured detail map, so that the data model is truly non-relational and each sale is self-contained.

#### Acceptance Criteria

1. THE RegisterSaleHandler SHALL accept a single `POST /sales` request containing the full cart as a JSON array of items, where each item includes `productId` (string), `quantity` (integer), and `unitPrice` (decimal number).
2. WHEN a valid `POST /sales` request is received, THE RegisterSaleHandler SHALL generate a UUID as `saleId`, record the current timestamp as `createdAt`, calculate the `totalPrice` as the sum of `quantity * unitPrice` for all items, and store a single item in the SalesTable.
3. WHEN storing the sale, THE RegisterSaleHandler SHALL write a single DynamoDB item with `saleId` as the partition key and a `detail` attribute of type Map containing: `createdAt` (ISO 8601 string), `totalPrice` (number), and `items` (list of maps, each with `productId`, `quantity`, `unitPrice`, and `subtotal`).
4. WHEN the sale is successfully stored, THE RegisterSaleHandler SHALL return HTTP 201 with a JSON body containing `saleId`, `createdAt`, `totalPrice`, and the full `detail` object.
5. IF the `POST /sales` request body is missing, malformed, or contains an empty items array, THEN THE RegisterSaleHandler SHALL return HTTP 400 with a JSON body containing an error description.
6. IF any item in the request array is missing `productId`, `quantity`, or `unitPrice`, or if any of those values are invalid (non-positive quantity, non-positive unitPrice, empty productId), THEN THE RegisterSaleHandler SHALL return HTTP 400 with a JSON body describing the validation error.
7. IF the DynamoDB write operation fails, THEN THE RegisterSaleHandler SHALL return HTTP 500 with a JSON body containing a generic internal error description.
8. WHEN the Cajero confirms a sale from the POS_App, THE POS_App SHALL send a single `POST /sales` request containing all Item_Carrito entries as the items array, instead of one request per item.
9. WHEN the API_Backend responds with HTTP 201 to the single `POST /sales` request, THE POS_App SHALL display the Ticket showing the `saleId`, `createdAt`, `totalPrice`, and the list of items from the `detail` object, and SHALL empty the Carrito.
10. IF the single `POST /sales` request fails, THEN THE POS_App SHALL display an error message indicating the sale could not be registered and SHALL NOT empty the Carrito.

### Requirement 10: Infrastructure Deployment and Real Consumption

**User Story:** As a developer, I want the infrastructure to be deployable with SAM and the frontend to consume the real API Gateway URL, so that the system can be tested and demonstrated in a real AWS environment.

#### Acceptance Criteria

1. THE SAM SHALL build the project successfully when the command `sam build` is executed from the project root, producing a deployable artifact.
2. WHEN `sam deploy` is executed after a successful `sam build`, THE SAM SHALL deploy all Lambda functions, the API Gateway, and the DynamoDB tables defined in `template.yaml` to the configured AWS account and region.
3. WHEN the SAM stack deployment completes successfully, THE SAM SHALL output the `ApiBaseUrl` value in the stack Outputs, containing the base URL of the deployed API Gateway.
4. THE POS_App SHALL read the API Gateway base URL from the environment variable `VITE_API_BASE_URL` at build time, and SHALL NOT hardcode any localhost or development URL in production builds.
5. WHEN the frontend is built for production using `npm run build` inside the `pos-frontend` directory, THE POS_App SHALL produce a static bundle that uses the `VITE_API_BASE_URL` value set at build time as the base URL for all API requests.
6. THE project repository SHALL include a `README.md` or equivalent documentation file that describes the complete build and deploy process, including: prerequisites, the `sam build && sam deploy` commands, how to set `VITE_API_BASE_URL` from the SAM stack output, and how to build and serve the frontend.
7. IF `sam build` fails due to a compilation error or missing dependency, THEN THE SAM SHALL display a descriptive error message indicating the cause of the failure.
8. IF `sam deploy` fails due to an AWS permissions error or resource conflict, THEN THE SAM SHALL display a descriptive error message and SHALL NOT leave the stack in a partially deployed state without rollback.
