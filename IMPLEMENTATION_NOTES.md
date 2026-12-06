# FITNESSO: custom meal ordering enhancements

## Running locally

1. Keep the current `server/.env` credentials on your own machine. Do not place this file inside shared ZIPs. Create it from `server/.env.example` if missing.
2. In `server/`: `npm install`, `npm run seed`, then `npm run dev`. `npm run seed` adds sample prices **only when missing**; any existing administrator-entered ingredient price is retained. Seed prices are illustrative EGP prices, not vendor quotes. If necessary, run `npm run admin:setup` for a development admin account.
3. In `client/`: `npm install`, `npm run dev`.
4. Navigate to `/custom-meal`, assemble the order, review and confirm. Orders appear at `/orders` and `/admin`.

## Modified files

- `server/models/index.js`: optional image, preparation and per-gram price on ingredients; custom order snapshots, statuses, status history, idempotency index on orders.
- `server/routes/api.js`: customer custom-order endpoint with DB-side recalculation, validation, idempotency and session transaction; controlled admin status transitions; ingredient editing.
- `server/services/customOrders.js`: unit-testable price and nutrient calculations.
- `server/seed/seed.js`: non-destructive initial pricing/backfill.
- `server/middleware/errors.js`: safer API errors; details logged on server.
- `server/tests/customOrders.test.js`: isolated arithmetic and validation tests.
- `client/src/App.jsx`: in-form login/register errors; no auth-success popups, live My Orders/Order Details refresh.
- `client/src/components/FitnessoExtras.jsx`: ingredient cards, editable grams, live totals, confirmation and ordering; admin management, search/filter and polling.
- `client/src/index.css`: responsive ingredient cards and order presentation.

## Compatibility / migrations

This version extends the **existing** MongoDB `ingredients` and `orders` collections. No tables or collections are dropped, no existing records are deleted. MongoDB/Mongoose creates new optional fields and an idempotency index. Existing menu orders retain their legacy status lifecycle. Custom orders use `Ordered → Preparing → Ready → Completed`, with cancellation available. Old orders retain stored price snapshots. MongoDB replica-set/Atlas support is required for custom-order transactions.

## Verification limits

Static JavaScript checks and isolated arithmetic tests ran successfully. Full browser build and end-to-end tests couldn't be run in this environment because package installation did not complete. Live MongoDB Atlas credentials were not available, so transaction creation, dashboard updates, admin login and browser workflows **have not been verified against your database**. Local test prices are examples; adjust via Admin before real use.

## Security considerations

Authentication uses the existing JWT architecture. API validates session and admin role for protected admin actions. Customer order list queries filter by the authenticated user. Request-submitted totals are ignored in favor of DB-side recomputation. API responses are sanitized; technical diagnostics are logged only to the server. For a production deployment, review JWT storage, CSP, rate-limits, MongoDB permissions, and payment integration. The application currently uses Cash on Delivery for custom orders: no real payment is collected.
