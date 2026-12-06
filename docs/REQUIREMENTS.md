# FITNESSO Requirements Snapshot

## Functional
1. Guests browse the public restaurant menu and calculate a general adult calorie estimate.
2. Customers register, log in, manage their fitness profile, and receive ranked catalog meal recommendations.
3. Customers manage a server-persisted cart, submit delivery details, place orders, and view their own order history/status.
4. Customers separately log meals actually consumed; order placement does not create a nutrition log.
5. Customers generate a seven-day meal plan using available catalog meals.
6. Admins view summary metrics, manage meal records and order statuses, and inspect customers/transactions.

## Non-functional
- Separate React/Vite client and Express API.
- MongoDB Atlas only; no local MongoDB service required.
- Password hashing, JWT authorization, role checks, Helmet, CORS and authentication rate limiting.
- Responsive UI and reduced-motion support.
- Server-calculated order totals and user-scoped customer records.
- Secrets are read from environment variables and excluded from the archive.

## Scope notes
The included implementation is a runnable project foundation with core customer and admin flows. Before a public commercial launch, complete image upload/storage, verified allergen/cross-contact workflows, formal privacy/terms pages, production payment integration, delivery integration, richer admin meal/category CRUD screens, automated end-to-end tests, and accessibility/security review.
