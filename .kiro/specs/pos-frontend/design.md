# Design Document — POS Frontend

## Overview

The POS Frontend is a single-page web application (SPA) that provides cashiers with a fast, keyboard-first interface for processing sales. It communicates exclusively with the existing serverless backend deployed on AWS API Gateway (HTTP API v2) + Lambda + DynamoDB.

The application covers three main workflows:

1. **Product search** — query `GET /products/search?q=<term>` and display results.
2. **Cart management** — add, modify, and remove items in an in-memory cart.
3. **Sale confirmation** — send a single `POST /sales` with the full cart and display a receipt ticket.

Additionally, the spec includes:

- A **backend extension**: a new `GET /products/search` Lambda handler (`SearchProductHandler`) added to the existing Java project and registered in `template.yaml`.
- **Product registration from the frontend**: a modal/panel (`RegisterProductModal`) that allows Admins to register new products via `POST /products` directly from the POS interface.
- **Non-relational sales model**: each sale is stored as a single DynamoDB item with a `detail` Map attribute; the `RegisterSaleHandler` accepts the full cart in one `POST /sales` call.
- **Infrastructure deployment**: the backend is deployed via `sam build && sam deploy`; the frontend reads `VITE_API_BASE_URL` from the SAM stack output at build time.

### Technology Choices

| Layer | Choice | Rationale |
|---|---|---|
| Frontend framework | **React 18 + TypeScript** | Component model maps naturally to the three UI zones; TypeScript catches data-shape bugs at compile time |
| Build tool | **Vite** | Fast HMR, minimal config, native ESM output |
| HTTP client | **Axios** | Interceptors simplify global timeout (10 s) and loading-state management |
| State management | **React Context + useReducer** | Cart state is local to the session; no need for an external store |
| Styling | **CSS Modules** | Scoped styles without a heavy framework; keeps bundle small |
| Testing (unit/property) | **Vitest + fast-check** | Vitest integrates with Vite; fast-check provides property-based testing for pure cart and validation logic |
| Backend extension | **Java 21 + AWS SDK v2** | Consistent with the existing Lambda handlers |

---

## Architecture

```mermaid
graph TD
    subgraph Browser
        A[POS App - React SPA]
        A --> B[SearchPanel]
        A --> C[CartPanel]
        A --> D[TotalsPanel]
        A --> E[TicketModal]
        A --> F[HelpBar]
        A --> N[RegisterProductModal]
    end

    subgraph State
        G[CartContext / useReducer]
        H[ApiService - Axios]
    end

    A --> G
    A --> H

    subgraph AWS
        I[API Gateway HTTP API v2]
        J[SearchProductHandler - Lambda]
        K[RegisterSaleHandler - Lambda]
        L[ProductsTable - DynamoDB]
        M[SalesTable - DynamoDB]
        O[RegisterProductHandler - Lambda]
    end

    H -->|GET /products/search?q=| I
    H -->|POST /sales - full cart| I
    H -->|POST /products| I
    I --> J --> L
    I --> K --> M
    I --> O --> L
```

### Key Architectural Decisions

- **No backend-for-frontend (BFF)**: The SPA calls the AWS API Gateway directly. CORS must be enabled on the HTTP API — the SAM `template.yaml` configures `CorsConfiguration` on the `HttpApi` resource to allow the frontend origin, `GET`, `POST`, and the `Content-Type` header.
- **In-memory cart**: Cart state lives in a React Context backed by `useReducer`. It is never persisted to `localStorage` or the backend until the cashier confirms the sale.
- **Single sale request**: When confirming, the app sends one `POST /sales` with the full cart as a JSON array. A single atomic call replaces the previous `Promise.allSettled` multi-request approach, eliminating partial-failure scenarios at the item level.
- **Global keyboard handler**: A single `useEffect` at the root component registers `keydown` listeners for F2, F4, F8, F12, and Escape, dispatching actions to the cart reducer or calling focus helpers.

---

## Components and Interfaces

### Frontend Components

```
App
├── Header              — business name + live clock (updates every 60 s)
├── SearchPanel
│   ├── SearchInput     — controlled input, triggers search on Enter / button click
│   └── ResultList      — keyboard-navigable dropdown of search results
├── CartPanel
│   ├── EmptyCartMessage
│   └── CartTable
│       └── CartRow[]   — each row: name, productId, qty (editable), unitPrice, subtotal; Delete key removes row
├── TotalsPanel
│   ├── TotalDisplay    — accumulated total, hidden when cart is empty
│   └── ConfirmButton   — disabled when cart empty or sale in progress
├── TicketModal         — shown after successful sale; blocks close for 3 s; displays saleId, createdAt, totalPrice, and items from detail
├── RegisterProductModal — opened via F4 or button; form with name, price, stock fields; calls POST /products
├── HelpBar             — always-visible shortcut legend (F2, F4, F8, F12, Esc)
└── ConnectivityBanner  — shown when API is unreachable; hidden within 2 s of recovery
```

### ApiService Interface (TypeScript)

```typescript
// src/services/api.ts

export interface Product {
  productId: string;
  name: string;
  price: number;
  stock: number;
}

export interface RegisterProductRequest {
  name: string;    // non-empty, trimmed
  price: number;   // positive, max 2 decimal places
  stock: number;   // non-negative integer
}

export interface SaleItem {
  productId: string;
  quantity: number;   // positive integer
  unitPrice: number;  // positive, max 2 decimal places
}

export interface SaleItemDetail extends SaleItem {
  subtotal: number;   // quantity * unitPrice, rounded to 2 dp
}

export interface SaleRequest {
  items: SaleItem[];  // full cart — one request for the entire sale
}

export interface SaleResponse {
  saleId: string;     // UUID generated by backend
  createdAt: string;  // ISO 8601
  totalPrice: number; // sum of all subtotals
  detail: {
    createdAt: string;
    totalPrice: number;
    items: SaleItemDetail[];
  };
}

/** Returns up to 20 products matching the query term. */
export function searchProducts(q: string): Promise<Product[]>;

/** Registers a new product. Throws on HTTP 4xx/5xx or timeout. */
export function registerProduct(req: RegisterProductRequest): Promise<Product>;

/** Registers a complete sale (full cart). Throws on HTTP 4xx/5xx or timeout. */
export function registerSale(req: SaleRequest): Promise<SaleResponse>;
```

### Cart Reducer Interface (TypeScript)

```typescript
// src/state/cartReducer.ts

export interface CartItem {
  product: Product;
  quantity: number;   // 1–9999
  subtotal: number;   // quantity * product.price, rounded to 2 dp
}

export type CartAction =
  | { type: 'ADD_ITEM';    product: Product; quantity: number }
  | { type: 'UPDATE_QTY';  productId: string; quantity: number }
  | { type: 'REMOVE_ITEM'; productId: string }
  | { type: 'CLEAR_CART' };

export interface CartState {
  items: CartItem[];
  total: number; // sum of all subtotals
}

export function cartReducer(state: CartState, action: CartAction): CartState;
```

### Client-Side Validation — RegisterProductModal

```typescript
// src/utils/productValidator.ts

/** Returns null if valid, or an error message string if invalid. */
export function validateProductName(name: string): string | null;
// Rule: trimmed value must be non-empty

export function validateProductPrice(price: unknown): string | null;
// Rule: must be a positive number with at most 2 decimal places

export function validateProductStock(stock: unknown): string | null;
// Rule: must be a non-negative integer (0, 1, 2, …)
```

### Backend Extension — SearchProductHandler

```java
// com.salesapi.handlers.SearchProductHandler
// implements RequestHandler<APIGatewayV2HTTPEvent, APIGatewayV2HTTPResponse>

// Query parameter: q (string, 1–100 chars)
// Algorithm:
//   1. Validate q (missing → 400, empty → 400, >100 chars → 400)
//   2. Attempt exact match: DynamoDB GetItem(productId = q)
//   3. If found → return [product]
//   4. Else: DynamoDB Scan with FilterExpression contains(lower(name), lower(q))
//   5. Sort results alphabetically by name, limit to 20
//   6. Return results (may be empty array)
//   7. On DynamoDB error → 500
```

### Backend Update — RegisterSaleHandler

```java
// com.salesapi.handlers.RegisterSaleHandler
// implements RequestHandler<APIGatewayV2HTTPEvent, APIGatewayV2HTTPResponse>

// Request body: { "items": [ { "productId": string, "quantity": int, "unitPrice": double }, ... ] }
// Algorithm:
//   1. Parse and validate request body (missing/malformed → 400, empty items array → 400)
//   2. Validate each item: non-empty productId, quantity > 0, unitPrice > 0 (invalid → 400)
//   3. Generate UUID as saleId
//   4. Record current timestamp as createdAt (ISO 8601)
//   5. Calculate totalPrice = sum(quantity * unitPrice) for all items, rounded to 2 dp
//   6. Build detail Map: { createdAt, totalPrice, items: [ { productId, quantity, unitPrice, subtotal }, ... ] }
//   7. Write single DynamoDB item: { saleId (PK), detail (Map) }
//   8. On success → HTTP 201 with { saleId, createdAt, totalPrice, detail }
//   9. On DynamoDB error → HTTP 500
```

---

## Data Models

### Product (from backend)

| Field | Type | Constraints |
|---|---|---|
| `productId` | string (UUID) | PK in DynamoDB ProductsTable |
| `name` | string | 1–200 chars, trimmed |
| `price` | number | 0.01–999999999.99, max 2 dp |
| `stock` | integer | 0–999999 |

### CartItem (frontend in-memory)

| Field | Type | Constraints |
|---|---|---|
| `product` | Product | full product object |
| `quantity` | integer | 1–9999 |
| `subtotal` | number | `quantity * product.price`, rounded to 2 dp |

### CartState (frontend in-memory)

| Field | Type | Description |
|---|---|---|
| `items` | CartItem[] | ordered list of cart entries |
| `total` | number | sum of all `subtotal` values, rounded to 2 dp |

### SaleRequest (sent to backend — full cart)

| Field | Type | Description |
|---|---|---|
| `items` | SaleItem[] | All cart items; must be non-empty |

### SaleItem (element of SaleRequest.items)

| Field | Type | Source |
|---|---|---|
| `productId` | string | `cartItem.product.productId` |
| `quantity` | integer | `cartItem.quantity` |
| `unitPrice` | number | `cartItem.product.price` |

### SaleResponse (received from backend)

| Field | Type | Description |
|---|---|---|
| `saleId` | string (UUID) | generated by backend |
| `createdAt` | string | ISO 8601 timestamp |
| `totalPrice` | number | sum of all `quantity * unitPrice`, rounded to 2 dp |
| `detail` | object | full sale detail (see below) |
| `detail.createdAt` | string | ISO 8601 timestamp (same as top-level) |
| `detail.totalPrice` | number | same as top-level `totalPrice` |
| `detail.items` | SaleItemDetail[] | list of items with subtotals |

### SaleItemDetail (element of SaleResponse.detail.items)

| Field | Type | Description |
|---|---|---|
| `productId` | string | echoed from request |
| `quantity` | integer | echoed from request |
| `unitPrice` | number | echoed from request |
| `subtotal` | number | `quantity * unitPrice`, rounded to 2 dp |

### DynamoDB SalesTable — Item Schema

| Attribute | DynamoDB Type | Description |
|---|---|---|
| `saleId` | S (PK) | UUID generated by handler |
| `detail` | M (Map) | `{ createdAt: S, totalPrice: N, items: L[ M{productId:S, quantity:N, unitPrice:N, subtotal:N} ] }` |

### RegisterProductRequest (sent to backend)

| Field | Type | Constraints |
|---|---|---|
| `name` | string | non-empty after trimming |
| `price` | number | positive, max 2 decimal places |
| `stock` | integer | non-negative (≥ 0) |

### GET /products/search — Query Parameters

| Parameter | Type | Constraints |
|---|---|---|
| `q` | string | required, 1–100 chars |

### GET /products/search — Response

HTTP 200: `Product[]` (0–20 items, sorted alphabetically by name)  
HTTP 400: `{ "error": "<description>" }`  
HTTP 500: `{ "error": "Internal server error" }`

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Subtotal calculation invariant

*For any* cart item with a valid product price and a valid quantity (1–9999), the subtotal stored in the CartItem SHALL equal `quantity × price` rounded to 2 decimal places.

**Validates: Requirements 2.1, 2.5**

---

### Property 2: Cart total equals sum of subtotals

*For any* CartState with one or more items, the `total` field SHALL equal the sum of all `subtotal` values in `items`, rounded to 2 decimal places.

**Validates: Requirements 2.3, 2.5**

---

### Property 3: Adding a new product grows the cart by exactly one item

*For any* CartState and any product not already present in the cart, adding that product with a valid quantity SHALL increase `items.length` by exactly 1 and SHALL increase `total` by `quantity × price`.

**Validates: Requirements 2.1**

---

### Property 4: Adding a duplicate product merges quantities (within limit)

*For any* CartState containing a product P with existing quantity Q, adding P again with quantity D where `Q + D ≤ 9999` SHALL result in a single CartItem for P with quantity `Q + D` and the correct updated subtotal; the number of items SHALL remain unchanged.

**Validates: Requirements 2.2**

---

### Property 5: Quantity overflow is rejected

*For any* CartState containing a product P with existing quantity Q, adding P again with quantity D where `Q + D > 9999` SHALL leave the CartState unchanged.

**Validates: Requirements 2.2, 2.6**

---

### Property 6: Removing an item recalculates the total correctly

*For any* CartState with at least one item, removing any item SHALL produce a new CartState whose `total` equals the previous `total` minus the removed item's `subtotal`, and whose `items` array does not contain the removed item.

**Validates: Requirements 2.4**

---

### Property 7: Clear cart produces empty state

*For any* CartState (including non-empty states), applying the CLEAR_CART action SHALL produce a CartState with `items = []` and `total = 0`.

**Validates: Requirements 2.7**

---

### Property 8: Invalid quantity is rejected by the validator

*For any* value that is not a positive integer in the range [1, 9999] (including decimals, strings, zero, negatives, and values > 9999), the quantity validator SHALL return an invalid result and the cart SHALL remain unchanged.

**Validates: Requirements 2.6, 4.8**

---

### Property 9: Search with empty or whitespace-only term is rejected client-side

*For any* string composed entirely of whitespace characters (including the empty string), the POS_App SHALL not send a request to the API and SHALL return a validation error.

**Validates: Requirements 1.8**

---

### Property 10: Search Lambda — exact match takes priority over name search

*For any* product catalog and search term `q` that exactly matches an existing `productId`, the Search_Lambda SHALL return an array containing exactly that one product, regardless of whether other products have names containing `q`.

**Validates: Requirements 5.2**

---

### Property 11: Search Lambda — name search results are alphabetically ordered and capped at 20

*For any* product catalog and search term `q` that does not match any `productId` exactly, the Search_Lambda SHALL return at most 20 products, and the returned array SHALL be sorted in ascending alphabetical order by `name`.

**Validates: Requirements 5.3**

---

### Property 12: Search Lambda — invalid `q` parameter always returns HTTP 400

*For any* request to `GET /products/search` where `q` is absent, empty, or longer than 100 characters, the Search_Lambda SHALL return HTTP 400 with a non-empty error description.

**Validates: Requirements 5.5, 5.6**

---

### Property 13: Valid product registration form submits correct payload

*For any* combination of a non-empty name, a positive price with at most 2 decimal places, and a non-negative integer stock, submitting the `RegisterProductModal` form SHALL result in exactly one `POST /products` call whose request body contains exactly those `name`, `price`, and `stock` values.

**Validates: Requirements 8.3**

---

### Property 14: Whitespace-only product name is rejected client-side

*For any* string composed entirely of whitespace characters (including the empty string), submitting the product registration form with that value as `name` SHALL NOT send any request to the API and SHALL display a validation error message.

**Validates: Requirements 8.7**

---

### Property 15: Invalid price is rejected client-side

*For any* value that is not a positive number with at most 2 decimal places (including zero, negative numbers, values with more than 2 decimal places, and non-numeric strings), submitting the product registration form with that value as `price` SHALL NOT send any request to the API and SHALL display a validation error message.

**Validates: Requirements 8.8**

---

### Property 16: Invalid stock is rejected client-side

*For any* value that is not a non-negative integer (including negative numbers, decimal numbers, and non-numeric strings), submitting the product registration form with that value as `stock` SHALL NOT send any request to the API and SHALL display a validation error message.

**Validates: Requirements 8.9**

---

### Property 17: RegisterSaleHandler computes totalPrice correctly and returns complete response

*For any* non-empty array of valid sale items (each with a non-empty `productId`, positive integer `quantity`, and positive `unitPrice`), the `RegisterSaleHandler` SHALL return HTTP 201 with a response body where `totalPrice` equals the sum of `quantity × unitPrice` for all items (rounded to 2 decimal places), `saleId` is a valid UUID, `createdAt` is a valid ISO 8601 timestamp, and `detail.items` contains one entry per input item with the correct `subtotal`.

**Validates: Requirements 9.2, 9.4**

---

### Property 18: RegisterSaleHandler writes exactly one DynamoDB item with the correct structure

*For any* non-empty array of valid sale items, the `RegisterSaleHandler` SHALL invoke DynamoDB `PutItem` exactly once, writing an item whose partition key is `saleId` and whose `detail` attribute is a Map containing `createdAt`, `totalPrice`, and an `items` list with one entry per input item.

**Validates: Requirements 9.3**

---

### Property 19: RegisterSaleHandler rejects items with invalid fields

*For any* request array that contains at least one item with an empty `productId`, a non-positive `quantity`, or a non-positive `unitPrice`, the `RegisterSaleHandler` SHALL return HTTP 400 with a non-empty error description and SHALL NOT write anything to DynamoDB.

**Validates: Requirements 9.6**

---

### Property 20: Frontend sends exactly one POST /sales with all cart items

*For any* non-empty cart state, when the Cajero confirms the sale, the POS_App SHALL send exactly one `POST /sales` request whose `items` array contains one entry for every `CartItem` in the cart, with matching `productId`, `quantity`, and `unitPrice` values.

**Validates: Requirements 9.8**

---

## Error Handling

### Frontend Error Handling

| Scenario | Behavior |
|---|---|
| Search — network error or HTTP 5xx | Display error banner; keep search term; do not clear results |
| Search — empty term submitted | Show inline validation message; do not call API |
| Search — zero results | Show "no products found" message; keep focus on search field |
| Add item — invalid quantity | Show "La cantidad debe ser un número entero entre 1 y 9999"; keep focus on quantity field |
| Add item — quantity overflow (> 9999 combined) | Show quantity validation error; do not modify cart |
| Sale confirmation — request fails (network, 4xx, 5xx, timeout) | Show error message; keep cart intact |
| Sale confirmation — timeout (> 10 s) | Cancel request; show timeout message; keep cart intact |
| Product registration — name empty/whitespace | Show validation message; do not call API; keep form fields |
| Product registration — price invalid | Show validation message; do not call API; keep form fields |
| Product registration — stock invalid | Show validation message; do not call API; keep form fields |
| Product registration — HTTP 400 from backend | Show error description from response; keep form fields |
| Product registration — network error, HTTP 5xx, or timeout | Show error message; keep form fields |
| Connectivity check at startup | Show connectivity error banner at top of screen |
| Connectivity restored | Hide banner within 2 seconds |
| Loading state | Show spinner/progress bar while any request is active; hide on completion or cancellation |

### Backend Error Handling (SearchProductHandler)

| Scenario | HTTP Status | Response Body |
|---|---|---|
| `q` absent or empty | 400 | `{ "error": "Search parameter 'q' is required" }` |
| `q` exceeds 100 chars | 400 | `{ "error": "Search parameter 'q' must not exceed 100 characters" }` |
| DynamoDB error | 500 | `{ "error": "Internal server error" }` |
| No results found | 200 | `[]` |
| Results found | 200 | `[Product, ...]` |

### Backend Error Handling (RegisterSaleHandler — updated)

| Scenario | HTTP Status | Response Body |
|---|---|---|
| Request body missing or malformed | 400 | `{ "error": "Request body is required and must be valid JSON" }` |
| `items` array is empty or absent | 400 | `{ "error": "items array must contain at least one item" }` |
| Any item has empty `productId` | 400 | `{ "error": "productId is required for all items" }` |
| Any item has non-positive `quantity` | 400 | `{ "error": "quantity must be a positive integer" }` |
| Any item has non-positive `unitPrice` | 400 | `{ "error": "unitPrice must be a positive number" }` |
| DynamoDB write error | 500 | `{ "error": "Internal server error" }` |
| Sale stored successfully | 201 | `{ saleId, createdAt, totalPrice, detail }` |

### Axios Global Configuration

```typescript
// src/services/api.ts
const client = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  timeout: 10_000, // 10 seconds — Requirement 7.3
});
```

---

## Testing Strategy

### Dual Testing Approach

The testing strategy combines **unit/example-based tests** for specific scenarios and **property-based tests** (via `fast-check`) for universal invariants over the cart reducer and validation logic.

### Property-Based Tests (Vitest + fast-check)

Each property test runs a minimum of **100 iterations**. Tests are tagged with a comment referencing the design property.

| Property | Test file | fast-check arbitraries |
|---|---|---|
| P1 — Subtotal invariant | `cartReducer.property.test.ts` | `fc.integer({min:1,max:9999})`, `fc.float({min:0.01,max:999999999.99})` |
| P2 — Total = sum of subtotals | `cartReducer.property.test.ts` | `fc.array(cartItemArb)` |
| P3 — New product grows cart by 1 | `cartReducer.property.test.ts` | `fc.record({product: productArb, quantity: qtyArb})` |
| P4 — Duplicate merges quantities | `cartReducer.property.test.ts` | `fc.integer({min:1,max:4999})` × 2 |
| P5 — Overflow rejected | `cartReducer.property.test.ts` | quantities summing > 9999 |
| P6 — Remove recalculates total | `cartReducer.property.test.ts` | `fc.array(cartItemArb, {minLength:1})` |
| P7 — Clear produces empty state | `cartReducer.property.test.ts` | `fc.array(cartItemArb)` |
| P8 — Invalid quantity rejected | `validator.property.test.ts` | `fc.oneof(fc.float(), fc.string(), fc.integer({max:0}), fc.integer({min:10000}))` |
| P9 — Empty/whitespace search rejected | `searchValidation.property.test.ts` | `fc.stringMatching(/^\s*$/)` |
| P10 — Exact match priority (backend) | `SearchProductHandlerTest.java` (jqwik) | `@ForAll` product catalog + matching productId |
| P11 — Name search ordered & capped (backend) | `SearchProductHandlerTest.java` (jqwik) | `@ForAll` product catalog + non-matching term |
| P12 — Invalid `q` returns 400 (backend) | `SearchProductHandlerTest.java` (jqwik) | `@ForAll` absent/empty/oversized q |
| P13 — Valid registration submits correct payload | `registerProduct.property.test.ts` | `fc.record({name: fc.string({minLength:1}), price: validPriceArb, stock: fc.nat()})` |
| P14 — Whitespace name rejected | `productValidator.property.test.ts` | `fc.stringMatching(/^\s*$/)` |
| P15 — Invalid price rejected | `productValidator.property.test.ts` | `fc.oneof(fc.float({max:0}), invalidDecimalArb, fc.string())` |
| P16 — Invalid stock rejected | `productValidator.property.test.ts` | `fc.oneof(fc.integer({max:-1}), fc.float(), fc.string())` |
| P17 — totalPrice correct + full response (backend) | `RegisterSaleHandlerTest.java` (jqwik) | `@ForAll` non-empty array of valid SaleItem |
| P18 — Single DynamoDB write with correct structure (backend) | `RegisterSaleHandlerTest.java` (jqwik) | `@ForAll` non-empty array of valid SaleItem + mocked DynamoDB |
| P19 — Invalid items return 400 (backend) | `RegisterSaleHandlerTest.java` (jqwik) | `@ForAll` arrays containing at least one invalid item |
| P20 — Frontend sends one POST /sales with all items | `apiService.property.test.ts` | `fc.array(cartItemArb, {minLength:1})` |

**Tag format:** `// Feature: pos-frontend, Property N: <property_text>`

### Unit / Example-Based Tests

- `SearchPanel.test.tsx` — single result auto-selects; multiple results show list; zero results shows message; error state shows banner.
- `CartRow.test.tsx` — Delete key removes item; inline quantity edit updates subtotal.
- `ConfirmButton.test.tsx` — disabled when cart empty; disabled during in-progress sale.
- `TicketModal.test.tsx` — close button disabled for first 3 seconds; shows `saleId`, `createdAt`, `totalPrice`, and all items from `detail`.
- `RegisterProductModal.test.tsx` — success (HTTP 201) clears form and shows confirmation; HTTP 400 shows backend error and retains fields; network error shows error and retains fields.
- `ApiService.test.ts` — timeout after 10 s; single `POST /sales` call with full cart payload; `registerProduct` sends correct body.
- `SearchProductHandlerTest.java` — exact match found; name fragment match; empty result; missing `q`; oversized `q`; DynamoDB error.
- `RegisterSaleHandlerTest.java` — missing body → 400; empty items array → 400; DynamoDB error → 500; valid request → 201 with correct structure.

### Backend Property Tests (jqwik — already in project)

The existing project uses **jqwik** for property-based testing (`.jqwik-database` is present). Backend properties P10–P12 will be implemented as jqwik `@Property` tests in `SearchProductHandlerTest.java`, consistent with the existing test infrastructure.

### Integration Tests

- End-to-end flow: search → add to cart → confirm sale → verify ticket displays correct `saleId`.
- Connectivity banner: mock API unavailable at startup; verify banner appears; restore mock; verify banner hides within 2 s.

---

## Deployment

### Backend — SAM Build and Deploy

The backend is defined in `template.yaml` using AWS SAM. The deployment process is:

```bash
# 1. Compile the Java project and package the JAR
mvn clean package -DskipTests

# 2. Build the SAM deployment artifact
sam build

# 3. Deploy to AWS (first time: guided; subsequent: uses samconfig.toml)
sam deploy --guided
```

After a successful `sam deploy`, the stack outputs the API Gateway base URL:

```
Outputs:
  ApiBaseUrl: https://<api-id>.execute-api.<region>.amazonaws.com
```

**CORS configuration**: The `HttpApi` resource in `template.yaml` must include a `CorsConfiguration` block to allow the frontend origin:

```yaml
  ServerlessHttpApi:
    Type: AWS::Serverless::HttpApi
    Properties:
      CorsConfiguration:
        AllowOrigins:
          - "*"           # restrict to the frontend domain in production
        AllowMethods:
          - GET
          - POST
        AllowHeaders:
          - Content-Type
```

Without this configuration, browser requests from the POS frontend will be blocked by the same-origin policy.

### Frontend — Build and Serve

The frontend is located in the `pos-frontend/` directory. To build for production:

```bash
cd pos-frontend

# Set the API base URL from the SAM stack output
export VITE_API_BASE_URL=https://<api-id>.execute-api.<region>.amazonaws.com

# Install dependencies (first time)
npm install

# Build the static bundle
npm run build
```

The resulting `dist/` directory contains the static bundle. It can be served from any static hosting service (S3 + CloudFront, Netlify, Vercel, etc.) or locally with:

```bash
npm run preview
```

### Environment Variable

| Variable | Required | Description |
|---|---|---|
| `VITE_API_BASE_URL` | Yes | Base URL of the deployed API Gateway, read at build time by Vite. Must not end with `/`. |

The variable is consumed in `src/services/api.ts`:

```typescript
const client = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  timeout: 10_000,
});
```

No localhost or hardcoded URL should appear in production builds. The Vite build will embed the value of `VITE_API_BASE_URL` at compile time; if the variable is not set, the build should fail with a descriptive error (enforced via a startup check in `api.ts`).

### Prerequisites

- Java 21 + Maven 3.8+
- AWS SAM CLI 1.100+
- AWS credentials configured (`aws configure` or environment variables)
- Node.js 20+ and npm 10+
