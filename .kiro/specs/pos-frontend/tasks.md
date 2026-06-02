# Implementation Plan: POS Frontend

## Overview

This plan implements the POS Frontend as a React 18 + TypeScript + Vite SPA that communicates with the existing AWS serverless backend, plus the backend extension (`SearchProductHandler` in Java). Tasks are ordered so each step builds on the previous one, ending with full integration. The backend extension is implemented first because the frontend depends on the `GET /products/search` endpoint.

The plan also covers three additional scopes:
- **RegisterSaleHandler (Req 9)**: updated to accept the full cart in a single `POST /sales` call and store one DynamoDB item with a `detail` Map attribute.
- **RegisterProductModal (Req 8)**: new frontend component that allows Admins to register products via `POST /products` directly from the POS interface, accessible via F4.
- **Infrastructure deployment (Req 10)**: CORS configuration in `template.yaml`, `sam build && sam deploy`, `VITE_API_BASE_URL` setup, frontend production build, and README documentation.

## Tasks

- [x] 1. Backend extension — SearchProductHandler (Java)
  - [x] 1.1 Create `SearchProductHandler.java` with input validation
    - Implement `RequestHandler<APIGatewayV2HTTPEvent, APIGatewayV2HTTPResponse>`
    - Validate `q`: absent → 400, empty → 400, >100 chars → 400 using `ResponseBuilder`
    - Return appropriate JSON error bodies per design error-handling table
    - _Requirements: 5.1, 5.5, 5.6_

  - [x]* 1.2 Write property test for SearchProductHandler — invalid `q` returns HTTP 400 (jqwik)
    - **Property 12: Invalid `q` parameter always returns HTTP 400**
    - **Validates: Requirements 5.5, 5.6**
    - Use `@Property` + `@ForAll` with absent, empty, and oversized `q` arbitraries
    - Tag: `// Feature: pos-frontend, Property 12: Invalid q returns 400`

  - [x] 1.3 Implement DynamoDB exact-match and name-fragment search logic
    - Step 1: `GetItem` on `ProductsTable` with `productId = q`; if found return `[product]`
    - Step 2: `Scan` with `FilterExpression contains(lower(name), lower(q))`; sort alphabetically by name; limit to 20
    - Return HTTP 200 with result array (may be empty)
    - Handle DynamoDB errors → HTTP 500
    - _Requirements: 5.2, 5.3, 5.4, 5.7_

  - [x]* 1.4 Write property test — exact match takes priority over name search (jqwik)
    - **Property 10: Exact match takes priority over name search**
    - **Validates: Requirements 5.2**
    - Use `@Property` with arbitrary product catalog where `q` matches an existing `productId`
    - Assert returned array has exactly 1 element equal to that product
    - Tag: `// Feature: pos-frontend, Property 10: Exact match priority`

  - [x]* 1.5 Write property test — name search results are alphabetically ordered and capped at 20 (jqwik)
    - **Property 11: Name search results are alphabetically ordered and capped at 20**
    - **Validates: Requirements 5.3**
    - Use `@Property` with arbitrary catalog (>20 products) and term that matches by name only
    - Assert `result.size() <= 20` and list is sorted ascending by name
    - Tag: `// Feature: pos-frontend, Property 11: Name search ordered and capped`

  - [x] 1.6 Register `SearchProductFunction` in `template.yaml`
    - Add `SearchProductFunction` SAM resource pointing to `SearchProductHandler::handleRequest`
    - Set `PRODUCTS_TABLE_NAME` environment variable
    - Add `HttpApi` event: `GET /products`  path `/products/search`
    - _Requirements: 5.1_

  - [x] 1.7 Write unit tests for SearchProductHandler (example-based)
    - Test: exact match found → returns `[product]`
    - Test: name fragment match → returns sorted list ≤ 20
    - Test: no match → returns `[]`
    - Test: missing `q` → 400
    - Test: oversized `q` → 400
    - Test: DynamoDB error → 500
    - _Requirements: 5.1–5.7_

- [x] 2. Checkpoint — Backend compiles and all backend tests pass
  - Run `mvn test` and ensure all existing tests plus new SearchProductHandler tests pass. Ask the user if questions arise.

- [x] 3. Frontend project setup
  - [x] 3.1 Scaffold Vite + React 18 + TypeScript project
    - Run `npm create vite@latest pos-frontend -- --template react-ts` inside the workspace
    - Install dependencies: `axios`, `vitest`, `@vitest/ui`, `fast-check`, `@testing-library/react`, `@testing-library/user-event`, `jsdom`
    - Configure `vite.config.ts` with `test: { environment: 'jsdom', globals: true }`
    - Add `VITE_API_BASE_URL` to `.env.local` pointing to the API Gateway base URL
    - _Requirements: 6.1_

  - [x] 3.2 Define shared TypeScript interfaces and types
    - Create `src/types/index.ts` with `Product`, `CartItem`, `CartState`, `SaleRequest`, `SaleResponse`
    - Ensure types match the design document data models exactly
    - _Requirements: 1.2, 2.1, 3.1_

- [x] 4. Cart reducer and validation logic
  - [x] 4.1 Implement `cartReducer` and `CartContext`
    - Create `src/state/cartReducer.ts` implementing `ADD_ITEM`, `UPDATE_QTY`, `REMOVE_ITEM`, `CLEAR_CART`
    - `ADD_ITEM`: merge if product exists and `Q + D ≤ 9999`; reject (no-op) if overflow
    - `UPDATE_QTY`: update subtotal; `REMOVE_ITEM`: remove and recalculate total; `CLEAR_CART`: reset to `{items:[], total:0}`
    - Subtotals and total rounded to 2 decimal places
    - Create `src/state/CartContext.tsx` wrapping the reducer with React Context
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.7_

  - [x]* 4.2 Write property test — subtotal calculation invariant (fast-check)
    - **Property 1: Subtotal calculation invariant**
    - **Validates: Requirements 2.1, 2.5**
    - File: `src/state/__tests__/cartReducer.property.test.ts`
    - Use `fc.integer({min:1,max:9999})` and `fc.float({min:0.01,max:999999999.99})`
    - Tag: `// Feature: pos-frontend, Property 1: Subtotal invariant`

  - [x]* 4.3 Write property test — cart total equals sum of subtotals (fast-check)
    - **Property 2: Cart total equals sum of subtotals**
    - **Validates: Requirements 2.3, 2.5**
    - File: `src/state/__tests__/cartReducer.property.test.ts`
    - Use `fc.array(cartItemArb)` to generate arbitrary cart states
    - Tag: `// Feature: pos-frontend, Property 2: Total = sum of subtotals`

  - [x]* 4.4 Write property test — adding a new product grows the cart by exactly one item (fast-check)
    - **Property 3: Adding a new product grows the cart by exactly one item**
    - **Validates: Requirements 2.1**
    - File: `src/state/__tests__/cartReducer.property.test.ts`
    - Use `fc.record({product: productArb, quantity: qtyArb})` with product not in current cart
    - Tag: `// Feature: pos-frontend, Property 3: New product grows cart by 1`

  - [x]* 4.5 Write property test — adding a duplicate product merges quantities (fast-check)
    - **Property 4: Adding a duplicate product merges quantities within limit**
    - **Validates: Requirements 2.2**
    - File: `src/state/__tests__/cartReducer.property.test.ts`
    - Use `fc.integer({min:1,max:4999})` × 2 ensuring `Q + D ≤ 9999`
    - Tag: `// Feature: pos-frontend, Property 4: Duplicate merges quantities`

  - [x]* 4.6 Write property test — quantity overflow is rejected (fast-check)
    - **Property 5: Quantity overflow is rejected**
    - **Validates: Requirements 2.2, 2.6**
    - File: `src/state/__tests__/cartReducer.property.test.ts`
    - Generate quantities where `Q + D > 9999`; assert CartState is unchanged
    - Tag: `// Feature: pos-frontend, Property 5: Overflow rejected`

  - [x]* 4.7 Write property test — removing an item recalculates the total correctly (fast-check)
    - **Property 6: Removing an item recalculates the total correctly**
    - **Validates: Requirements 2.4**
    - File: `src/state/__tests__/cartReducer.property.test.ts`
    - Use `fc.array(cartItemArb, {minLength:1})`; pick random item to remove; assert total
    - Tag: `// Feature: pos-frontend, Property 6: Remove recalculates total`

  - [x]* 4.8 Write property test — clear cart produces empty state (fast-check)
    - **Property 7: Clear cart produces empty state**
    - **Validates: Requirements 2.7**
    - File: `src/state/__tests__/cartReducer.property.test.ts`
    - Use `fc.array(cartItemArb)` including empty arrays; assert `{items:[], total:0}`
    - Tag: `// Feature: pos-frontend, Property 7: Clear produces empty state`

  - [x] 4.9 Implement quantity validator
    - Create `src/utils/validators.ts` with `validateQuantity(value: unknown): ValidationResult`
    - Reject: non-integer, decimal, string, zero, negative, >9999
    - Return `{ valid: false, message: "La cantidad debe ser un número entero entre 1 y 9999" }` on failure
    - _Requirements: 2.6, 4.8_

  - [x]* 4.10 Write property test — invalid quantity is rejected by the validator (fast-check)
    - **Property 8: Invalid quantity is rejected by the validator**
    - **Validates: Requirements 2.6, 4.8**
    - File: `src/utils/__tests__/validator.property.test.ts`
    - Use `fc.oneof(fc.float(), fc.string(), fc.integer({max:0}), fc.integer({min:10000}))`
    - Tag: `// Feature: pos-frontend, Property 8: Invalid quantity rejected`

- [x] 5. API service layer
  - [x] 5.1 Implement `ApiService` with Axios
    - Create `src/services/api.ts` with `axios.create({ baseURL: VITE_API_BASE_URL, timeout: 10_000 })`
    - Implement `searchProducts(q: string): Promise<Product[]>` calling `GET /products/search?q=`
    - Implement `registerSale(req: SaleRequest): Promise<SaleResponse>` calling `POST /sales`
    - Add request/response interceptors to manage global loading state and connectivity detection
    - _Requirements: 1.1, 3.1, 7.3, 7.4_

  - [x] 5.2 Implement search term validator
    - Create `src/utils/searchValidation.ts` with `validateSearchTerm(term: string): ValidationResult`
    - Reject empty string and whitespace-only strings
    - _Requirements: 1.8_

  - [x]* 5.3 Write property test — empty/whitespace search term is rejected client-side (fast-check)
    - **Property 9: Empty or whitespace-only search term is rejected client-side**
    - **Validates: Requirements 1.8**
    - File: `src/utils/__tests__/searchValidation.property.test.ts`
    - Use `fc.stringMatching(/^\s*$/)` to generate whitespace-only strings
    - Assert no API call is made and a validation error is returned
    - Tag: `// Feature: pos-frontend, Property 9: Empty search rejected`

  - [x]* 5.4 Write unit tests for ApiService
    - Test: timeout after 10 s (mock Axios with delay)
    - Test: partial failure detection via `Promise.allSettled` in sale confirmation
    - Test: connectivity error on startup
    - _Requirements: 7.1, 7.3, 3.4, 3.5_

- [x] 6. Checkpoint — All frontend unit and property tests pass
  - Run `npx vitest --run` inside `pos-frontend/`. Ensure all cart reducer, validator, and API service tests pass. Ask the user if questions arise.

- [x] 7. UI components — Search zone
  - [x] 7.1 Implement `SearchInput` component
    - Controlled input; on Enter or button click: validate term, call `searchProducts`, handle results
    - Single result → auto-select product, move focus to quantity field (Requirement 1.3)
    - Zero results → show "no products found" message, keep focus on search field (Requirement 1.4)
    - Multiple results → show `ResultList` (Requirement 1.5)
    - Error → show error banner, keep search term (Requirement 1.6)
    - Empty submit → show validation message, no API call (Requirement 1.8)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_

  - [x] 7.2 Implement `ResultList` component
    - Keyboard-navigable dropdown: arrow keys move selection; Enter selects; Escape closes list
    - Boundary behavior: no wrap at first/last item (Requirement 4.5)
    - Mouse click also selects a result
    - _Requirements: 1.5, 4.1, 4.5_

  - [x] 7.3 Implement `SearchPanel` composing `SearchInput` and `ResultList`
    - Expose `onProductSelected(product: Product, quantity: number)` callback
    - _Requirements: 1.1–1.8_

  - [x]* 7.4 Write unit tests for SearchPanel
    - Test: single result auto-selects and moves focus to quantity
    - Test: multiple results show `ResultList`
    - Test: zero results shows "no products found" message
    - Test: error state shows error banner
    - Test: empty submit shows validation message without API call
    - _Requirements: 1.3, 1.4, 1.5, 1.6, 1.8_

- [x] 8. UI components — Cart zone
  - [x] 8.1 Implement `CartRow` component
    - Display: product name, `productId`, quantity (inline editable), unit price, subtotal
    - Numeric values right-aligned
    - Inline quantity edit: validate on blur/Enter; update via `UPDATE_QTY` dispatch
    - Delete/Supr key on focused row → dispatch `REMOVE_ITEM` immediately (Requirement 4.6)
    - _Requirements: 2.4, 2.5, 4.6, 6.4_

  - [x] 8.2 Implement `CartTable` and `EmptyCartMessage`
    - `CartTable`: renders `CartRow[]` from `CartContext`
    - `EmptyCartMessage`: shown when `items.length === 0` with prompt to search
    - _Requirements: 6.3, 6.4_

  - [x] 8.3 Implement `CartPanel` composing `CartTable` and `EmptyCartMessage`
    - _Requirements: 6.1, 6.3, 6.4_

  - [x]* 8.4 Write unit tests for CartRow
    - Test: Delete key removes item from cart
    - Test: inline quantity edit updates subtotal
    - Test: invalid quantity shows error message and does not update cart
    - _Requirements: 2.5, 4.6_

- [x] 9. UI components — Totals, actions, and ticket
  - [x] 9.1 Implement `TotalDisplay` component
    - Show accumulated total with currency symbol and 2 decimal places
    - Hidden when cart is empty (Requirement 2.3)
    - _Requirements: 2.3, 6.5_

  - [x] 9.2 Implement `ConfirmButton` component
    - Disabled when cart is empty (Requirement 3.7)
    - Disabled while sale confirmation is in progress (Requirement 3.6)
    - On click: dispatch sale confirmation flow (all `POST /sales` via `Promise.allSettled`)
    - _Requirements: 3.1, 3.6, 3.7_

  - [x] 9.3 Implement `TotalsPanel` composing `TotalDisplay` and `ConfirmButton`
    - _Requirements: 6.1, 6.5_

  - [x] 9.4 Implement `TicketModal` component
    - Show after all `POST /sales` respond HTTP 201: business name, date/time, item list (name, qty, subtotal), total
    - Close button disabled for first 3 seconds (Requirement 6.6)
    - On close: clear cart and return focus to search field
    - _Requirements: 3.2, 6.6_

  - [x]* 9.5 Write unit tests for ConfirmButton and TicketModal
    - Test: `ConfirmButton` disabled when cart empty
    - Test: `ConfirmButton` disabled during in-progress sale
    - Test: `TicketModal` close button disabled for first 3 s
    - Test: `TicketModal` shows all sale IDs and total
    - _Requirements: 3.6, 3.7, 6.6_

- [x] 10. UI components — Header, HelpBar, ConnectivityBanner
  - [x] 10.1 Implement `Header` component
    - Display business name and current date/time; update time every 60 seconds via `setInterval`
    - _Requirements: 6.2_

  - [x] 10.2 Implement `HelpBar` component
    - Always-visible bar at bottom showing: F2 (search), F8 (clear cart), F12 (confirm), Esc (close list / clear field)
    - _Requirements: 4.7_

  - [x] 10.3 Implement `ConnectivityBanner` component
    - Shown when API is unreachable at startup or after a failed request
    - Hidden within 2 seconds of receiving a successful API response
    - _Requirements: 7.1, 7.2_

- [x] 11. Global keyboard handler and focus management
  - [x] 11.1 Implement global `useKeyboardShortcuts` hook
    - Register `keydown` listener at root: F2 → focus search field; F8 → dispatch `CLEAR_CART`; F12 → trigger sale confirmation (if cart non-empty and no sale in progress); Escape → close `ResultList` if open, else clear focused field
    - Disable F12 when cart is empty or sale in progress
    - _Requirements: 4.1, 4.7_

  - [x] 11.2 Implement Tab order and focus management utilities
    - Tab order (empty cart): search → quantity → add button → confirm button
    - Tab order (cart with items): search → quantity → add button → first cart item → confirm button
    - Expose `focusSearch()` helper used after add-to-cart and after ticket close
    - _Requirements: 4.2_

  - [x] 11.3 Implement quantity field Enter key handler
    - Enter with valid quantity → dispatch `ADD_ITEM`, return focus to search field
    - Enter with invalid quantity → show validation error, keep focus on quantity field
    - _Requirements: 4.4, 4.8_

- [x] 12. Assemble `App` component and apply CSS Modules layout
  - [x] 12.1 Compose `App` with all panels and providers
    - Wrap with `CartContext.Provider`
    - Render: `ConnectivityBanner`, `Header`, `SearchPanel`, `CartPanel`, `TotalsPanel`, `HelpBar`, `TicketModal` (conditional)
    - Mount `useKeyboardShortcuts` hook
    - _Requirements: 6.1_

  - [x] 12.2 Apply CSS Modules for three-zone layout
    - Three zones: search (top), cart (center), totals+actions (bottom)
    - Responsive: all zones visible without horizontal scroll at 1024×768
    - Numeric columns right-aligned in `CartTable`
    - _Requirements: 6.1, 6.4, 6.7_

- [x] 13. Connectivity check at startup
  - [x] 13.1 Implement startup connectivity probe
    - On app mount, send a lightweight request (e.g., `GET /products/search?q=_probe_` or HEAD) to detect API reachability
    - On failure → show `ConnectivityBanner`; on success → hide banner within 2 s
    - _Requirements: 7.1, 7.2_

- [x] 14. Sale confirmation flow — integration wiring
  - [x] 14.1 Wire sale confirmation en `ConfirmButton` / `TotalsPanel` (modelo no relacional)
    - On confirm: disable button + F12; build `SaleRequest` with `items` array from all `CartItem` entries (mapping `productId`, `quantity`, `unitPrice`)
    - Fire a **single** `registerSale(req)` call (`POST /sales` with full cart)
    - HTTP 201 → show `TicketModal` displaying `saleId`, `createdAt`, `totalPrice`, and `detail.items`; clear cart
    - Any failure (HTTP 4xx/5xx, network error, timeout >10 s) → show error message, keep cart, allow retry
    - _Requirements: 9.1, 9.4, 9.8, 9.9, 9.10, 3.6, 7.3_

  - [x]* 14.2 Write property test — frontend sends exactly one POST /sales with all cart items (fast-check)
    - **Property 20: Frontend sends exactly one POST /sales with all cart items**
    - **Validates: Requirements 9.8**
    - File: `src/services/__tests__/apiService.property.test.ts`
    - Use `fc.array(cartItemArb, {minLength:1})` to generate arbitrary non-empty carts
    - Mock Axios; assert exactly one POST call whose `items` array matches the cart exactly
    - Tag: `// Feature: pos-frontend, Property 20: Single POST /sales with full cart`

  - [x] 14.3 Handle pending search during sale confirmation
    - If a search request is in progress when F12/confirm is pressed, wait for it to complete before processing sale
    - If the blocking search fails or times out, show search error and allow sale to proceed with current cart
    - _Requirements: 7.5, 7.6_

- [x] 15. Final checkpoint — Full integration and all tests pass
  - Run `npx vitest --run` inside `pos-frontend/` and `mvn test` in the backend. Ensure all tests pass end-to-end. Ask the user if questions arise.

- [x] 16. Backend — Actualizar RegisterSaleHandler (modelo no relacional)
  - [x] 16.1 Refactorizar `RegisterSaleHandler.java` para aceptar el carrito completo
    - Cambiar el body esperado de un ítem individual a `{ "items": [ { "productId", "quantity", "unitPrice" }, ... ] }`
    - Validar: body ausente/malformado → 400; array `items` vacío o ausente → 400
    - Validar cada ítem: `productId` no vacío, `quantity > 0`, `unitPrice > 0`; cualquier fallo → 400
    - Generar `saleId = UUID.randomUUID().toString()`
    - Calcular `totalPrice = sum(quantity * unitPrice)` para todos los ítems, redondeado a 2 dp
    - Construir `detail` Map: `{ createdAt (ISO 8601), totalPrice, items: [ { productId, quantity, unitPrice, subtotal }, ... ] }`
    - Escribir **un solo** `PutItem` en `SalesTable` con PK `saleId` y atributo `detail` de tipo Map
    - Retornar HTTP 201 con `{ saleId, createdAt, totalPrice, detail }`; DynamoDB error → 500
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7_

  - [x]* 16.2 Write property test P17 — totalPrice correcto y respuesta completa (jqwik)
    - **Property 17: RegisterSaleHandler computes totalPrice correctly and returns complete response**
    - **Validates: Requirements 9.2, 9.4**
    - File: `src/test/java/com/salesapi/handlers/RegisterSaleHandlerTest.java`
    - Use `@Property` + `@ForAll` non-empty array of valid `SaleItem` arbitraries
    - Assert HTTP 201, `totalPrice == sum(qty * unitPrice)` rounded to 2 dp, `saleId` is UUID v4, `createdAt` is ISO 8601, `detail.items.size() == input.size()`
    - Tag: `// Feature: pos-frontend, Property 17: totalPrice correct + full response`

  - [x]* 16.3 Write property test P18 — un solo PutItem con estructura correcta (jqwik)
    - **Property 18: RegisterSaleHandler writes exactly one DynamoDB item with the correct structure**
    - **Validates: Requirements 9.3**
    - File: `src/test/java/com/salesapi/handlers/RegisterSaleHandlerTest.java`
    - Use `@Property` + mocked `DynamoDbClient`; assert `putItem` called exactly once; verify item has `saleId` as PK and `detail` Map with `createdAt`, `totalPrice`, and `items` list
    - Tag: `// Feature: pos-frontend, Property 18: Single DynamoDB write with correct structure`

  - [x]* 16.4 Write property test P19 — ítems inválidos retornan HTTP 400 (jqwik)
    - **Property 19: RegisterSaleHandler rejects items with invalid fields**
    - **Validates: Requirements 9.6**
    - File: `src/test/java/com/salesapi/handlers/RegisterSaleHandlerTest.java`
    - Use `@Property` + arrays containing at least one item with empty `productId`, non-positive `quantity`, or non-positive `unitPrice`
    - Assert HTTP 400 with non-empty error body; assert `putItem` never called
    - Tag: `// Feature: pos-frontend, Property 19: Invalid items return 400`

  - [x] 16.5 Write unit tests for updated RegisterSaleHandler (example-based)
    - Test: body ausente → 400
    - Test: `items` array vacío → 400
    - Test: ítem con `productId` vacío → 400
    - Test: ítem con `quantity <= 0` → 400
    - Test: ítem con `unitPrice <= 0` → 400
    - Test: DynamoDB error → 500
    - Test: request válido con 3 ítems → 201, `totalPrice` correcto, `detail.items` con 3 entradas y `subtotal` correcto por ítem
    - _Requirements: 9.1–9.7_

- [x] 17. Frontend — RegisterProductModal (Req 8)
  - [x] 17.1 Crear `src/utils/productValidator.ts` con validaciones client-side
    - Implementar `validateProductName(name: string): string | null` — rechaza vacío y solo-espacios
    - Implementar `validateProductPrice(price: unknown): string | null` — rechaza ≤ 0, más de 2 decimales, no numérico
    - Implementar `validateProductStock(stock: unknown): string | null` — rechaza negativos, decimales, no numérico
    - _Requirements: 8.7, 8.8, 8.9_

  - [x]* 17.2 Write property test P14 — nombre vacío/espacios rechazado (fast-check)
    - **Property 14: Whitespace-only product name is rejected client-side**
    - **Validates: Requirements 8.7**
    - File: `src/utils/__tests__/productValidator.property.test.ts`
    - Use `fc.stringMatching(/^\s*$/)` to generate whitespace-only strings
    - Assert `validateProductName` returns a non-null error string
    - Tag: `// Feature: pos-frontend, Property 14: Whitespace name rejected`

  - [x]* 17.3 Write property test P15 — precio inválido rechazado (fast-check)
    - **Property 15: Invalid price is rejected client-side**
    - **Validates: Requirements 8.8**
    - File: `src/utils/__tests__/productValidator.property.test.ts`
    - Use `fc.oneof(fc.float({max:0}), invalidDecimalArb, fc.string())` where `invalidDecimalArb` generates numbers with >2 decimal places
    - Assert `validateProductPrice` returns a non-null error string
    - Tag: `// Feature: pos-frontend, Property 15: Invalid price rejected`

  - [x]* 17.4 Write property test P16 — stock inválido rechazado (fast-check)
    - **Property 16: Invalid stock is rejected client-side**
    - **Validates: Requirements 8.9**
    - File: `src/utils/__tests__/productValidator.property.test.ts`
    - Use `fc.oneof(fc.integer({max:-1}), fc.float(), fc.string())`
    - Assert `validateProductStock` returns a non-null error string
    - Tag: `// Feature: pos-frontend, Property 16: Invalid stock rejected`

  - [x] 17.5 Implementar `RegisterProductModal` component
    - Crear `src/components/RegisterProductModal.tsx`
    - Formulario con campos controlados: `name` (text), `price` (number), `stock` (number)
    - On submit: ejecutar validaciones client-side (P14, P15, P16); si pasan, llamar `registerProduct(req)` via `ApiService`
    - HTTP 201 → mostrar mensaje de éxito, limpiar campos del formulario
    - HTTP 400 → mostrar descripción de error del backend, conservar campos
    - Error de red / HTTP 5xx / timeout → mostrar mensaje de error, conservar campos
    - Atajo de teclado F4 (global) → abrir/cerrar modal; Escape → cerrar modal
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9_

  - [x]* 17.6 Write property test P13 — formulario válido envía payload correcto (fast-check)
    - **Property 13: Valid product registration form submits correct payload**
    - **Validates: Requirements 8.3**
    - File: `src/components/__tests__/registerProduct.property.test.ts`
    - Use `fc.record({ name: fc.string({minLength:1}), price: validPriceArb, stock: fc.nat() })`
    - Mock `ApiService.registerProduct`; assert called exactly once with matching `name`, `price`, `stock`
    - Tag: `// Feature: pos-frontend, Property 13: Valid registration submits correct payload`

  - [x]* 17.7 Write unit tests for RegisterProductModal (example-based)
    - Test: HTTP 201 → muestra confirmación y limpia campos
    - Test: HTTP 400 → muestra error del backend, conserva campos
    - Test: error de red → muestra mensaje de error, conserva campos
    - Test: nombre vacío → no llama API, muestra validación
    - Test: precio inválido → no llama API, muestra validación
    - Test: stock inválido → no llama API, muestra validación
    - _Requirements: 8.4, 8.5, 8.6, 8.7, 8.8, 8.9_

  - [x] 17.8 Registrar F4 en `useKeyboardShortcuts` y agregar `RegisterProductModal` a `App`
    - Añadir `F4` al hook `useKeyboardShortcuts`: toggle `isRegisterProductOpen` state
    - Agregar `RegisterProductModal` al árbol de componentes en `App.tsx` (condicional)
    - Actualizar `HelpBar` para mostrar F4 en la leyenda de atajos
    - _Requirements: 8.1, 4.1, 4.7_

- [ ] 18. Despliegue de infraestructura (Req 10)
  - [x] 18.1 Configurar CORS en `template.yaml`
    - Agregar recurso explícito `ServerlessHttpApi` de tipo `AWS::Serverless::HttpApi` con `CorsConfiguration`:
      - `AllowOrigins: ["*"]` (restringir al dominio del frontend en producción)
      - `AllowMethods: [GET, POST]`
      - `AllowHeaders: [Content-Type]`
    - Referenciar `ServerlessHttpApi` en los eventos de `RegisterProductFunction`, `RegisterSaleFunction`, y `SearchProductFunction`
    - _Requirements: 10.2_

  - [ ] 18.2 Ejecutar `sam build && sam deploy` y capturar `ApiBaseUrl`
    - Ejecutar `mvn clean package -DskipTests` para generar el JAR
    - Ejecutar `sam build` desde la raíz del proyecto; verificar que compile sin errores
    - Ejecutar `sam deploy --guided` (primera vez) o `sam deploy` (con `samconfig.toml` existente)
    - Capturar el valor de `ApiBaseUrl` del output del stack
    - _Requirements: 10.1, 10.2, 10.3_

  - [ ] 18.3 Configurar `VITE_API_BASE_URL` y construir el frontend
    - Establecer `VITE_API_BASE_URL=<ApiBaseUrl del stack output>` en el entorno de build
    - Ejecutar `npm run build` dentro de `pos-frontend/`
    - Verificar que el bundle generado en `dist/` no contenga URLs hardcodeadas de localhost
    - _Requirements: 10.4, 10.5_

  - [x] 18.4 Documentar el proceso en `README.md`
    - Crear o actualizar `README.md` en la raíz del repositorio con:
      - Prerrequisitos (Java 21, Maven 3.8+, SAM CLI 1.100+, Node.js 20+, credenciales AWS)
      - Comandos `mvn clean package -DskipTests`, `sam build`, `sam deploy --guided`
      - Cómo obtener `ApiBaseUrl` del output del stack
      - Cómo configurar `VITE_API_BASE_URL` y ejecutar `npm run build`
      - Cómo servir el frontend localmente con `npm run preview`
    - _Requirements: 10.6_

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Backend tasks (1.x) must be completed before frontend API service tasks (5.x) to have a working `GET /products/search` endpoint
- Task 16.x (RegisterSaleHandler update) must be completed before task 14.1 (frontend sale confirmation wiring) to have the correct `POST /sales` contract
- Task 17.1 (productValidator) must be completed before task 17.5 (RegisterProductModal) since the modal depends on the validators
- Task 18.x (deployment) depends on all backend tasks (1.x, 16.x) being complete and the frontend being built (task 3.x onward)
- Each task references specific requirements for traceability
- Property tests use `fast-check` (frontend) and `jqwik` (backend), consistent with the existing project infrastructure
- The `pos-frontend` Vite project should be created as a subdirectory within the workspace
- `VITE_API_BASE_URL` must be set to the API Gateway base URL from `template.yaml` Outputs before running the frontend
- Task 14.1 replaces the previous `Promise.allSettled` multi-request approach with a single `POST /sales` call; the `TicketModal` must now display `saleId`, `createdAt`, `totalPrice`, and `detail.items` from the single response

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "3.1", "3.2"] },
    { "id": 1, "tasks": ["1.2", "1.3", "4.1", "4.9", "16.1"] },
    { "id": 2, "tasks": ["1.4", "1.5", "1.6", "1.7", "4.2", "4.3", "4.4", "4.5", "4.6", "4.7", "4.8", "4.10", "5.2", "16.2", "16.3", "16.4", "16.5"] },
    { "id": 3, "tasks": ["5.1", "5.3", "5.4", "17.1"] },
    { "id": 4, "tasks": ["7.1", "7.2", "8.1", "8.2", "10.1", "10.2", "10.3", "17.2", "17.3", "17.4"] },
    { "id": 5, "tasks": ["7.3", "7.4", "8.3", "8.4", "9.1", "9.2", "9.4", "11.1", "11.2", "11.3", "17.5"] },
    { "id": 6, "tasks": ["9.3", "9.5", "17.6", "17.7"] },
    { "id": 7, "tasks": ["12.1", "13.1", "17.8"] },
    { "id": 8, "tasks": ["12.2", "14.1"] },
    { "id": 9, "tasks": ["14.2", "14.3"] },
    { "id": 10, "tasks": ["18.1"] },
    { "id": 11, "tasks": ["18.2"] },
    { "id": 12, "tasks": ["18.3"] },
    { "id": 13, "tasks": ["18.4"] }
  ]
}
```
