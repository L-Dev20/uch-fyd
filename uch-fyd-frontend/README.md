# UCH-FyD frontend

Responsive marketplace for the UCH-FyD SOA project. It uses plain HTML, CSS and JavaScript, so no frontend build step or package installation is required. Vercel and the included Nginx image serve the storefront, the separate `admin.html` page and the `ayuda.html` help page as static files.

## Run

The storefront reads the catalog from the API Gateway. Serve it with the included Docker Compose stack or a local static server; it includes search/category filters, product pagination, a persistent cart, sign-in/register and checkout. Administrators use `admin.html`, which verifies the current session before showing product, order and account management. Product and order lists include search and pagination.

The storefront's help link opens `ayuda.html`. The contact form currently runs in the browser and does not send network requests or persist submissions. For refund or missing-delivery inquiries, it asks for the order ID and product name.

## Connect the API Gateway

Edit `config.js` only if the Gateway origin changes:

- Set `apiBaseUrl` to the gateway origin, such as `https://gateway.example.test`.
- Keep `demoMode` disabled; the storefront does not use local placeholder products.
- Update route paths to match the published service contracts.

The current default paths match the starter backend. In particular, Identity and Administration are one service under the `/identidad` route prefix. All calls go through the gateway; the browser never connects directly to MongoDB.

The adapter expects JSON responses. Catalog responses may be an array or an object containing `items`, `productos`, or `data`. Product properties accept either Spanish or English names (`id`/`_id`/`productoId`, `name`/`nombre`, `category`/`categoria`, `price`/`precio`, `stock`/`disponibilidad`). Login/register should return `{ token, user }` or `{ accessToken, user }`, with a `role` on the user. Order creation sends `{ items: [{ productoId, cantidad }], cliente }`, a Bearer token, and a unique `Idempotency-Key` header.

The backend uses HTTP 409 for insufficient stock. The frontend does not automatically retry a purchase. If the network fails after submission, it preserves the cart and the same idempotency key so the customer can retry without duplicating the order.

## Main files

- `index.html`: storefront, cart, authentication and purchase views.
- `admin.html`: separate administration page.
- `ayuda.html`: responsive support-contact form and order-help instructions.
- `styles.css`, `responsive.css`: shared visual system, responsive layout and pagination.
- `app.js`, `admin.js`, `ayuda.js`: storefront, administration and help-page behavior.
- `api-client.js`: shared Gateway request helper.
- `config.js`: gateway URL and route mapping.

The admin page redirects to sign-in when there is no session, validates the token with Identity/Admin, and returns to the storefront when the session is logged out or expires. Deactivating a product hides it from the storefront while preserving the record; deleting it permanently removes the catalog record. Existing order items keep their historical name and price snapshots.
