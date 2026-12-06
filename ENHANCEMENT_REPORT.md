# FITNESSO – enhancement report (November 25, 2026)

## Basis and design
Modified the existing React/Vite + Express + Mongoose project. Kept the original FITNESSSO navbar/logo, fonts, color variables, menu cards, and most page markup. No client-side mock ordering introduced. The live database remains the source of truth.

## Source files modified
- `client/src/App.jsx` — consolidated old calculator route into profile, old planner route into custom meal builder, removed unused duplicate components, server-backed calorie recommendations, order consumption confirmation, dashboard budget and polling, favorites stored in API, checkout saving/error state.
- `client/src/components/Layout.jsx` — reduced navigation to the five requested links; retained cart/account/logout and responsive navigation controls.
- `client/src/components/FitnessoExtras.jsx` — existing custom meal and order tools, added reliable ingredient image fallback; admin inline loading states and data updates.
- `client/src/context/AppContext.jsx` — lightweight shared refresh notification. Persisted values are fetched from server, not held only in this context.
- `client/src/index.css` — navigation underline, keyboard focus, feedback and target summary styles, reusing original palette.
- `client/public/ingredient-fallback.svg` — local fallback image when food photo URL is missing or unavailable.
- `server/models/index.js` — added calculated profile targets, favorite meal IDs and order `consumedAt` field.
- `server/routes/api.js` — validated profile save and server-side nutrition calculation; budget and recommendations; favorite endpoints; consumption confirmation endpoint; menu-order nutrition snapshots; cancellation guard.
- `server/seed/seed.js` — optional ingredient image URLs for original seed ingredients and *missing image fields only*; does not overwrite admin images or prices.

## Consolidation
- `/calculator` now redirects to `/profile`; the separate calculator view/component was removed. Profile now calculates BMR, TDEE, calories and macros on the backend when saved.
- `/planner` now redirects to `/custom-meal`; the legacy weekly planning feature renders below the builder instead of appearing as a separate navigation item. Existing weekly planning records and APIs are retained; no historical data deleted.
- Existing `/nutrition` and `/orders` remain available for nutrition logs and order history, rather than duplicating them inside the merged page.

## Nutrition semantics
- `GET /api/nutrition/budget` combines the target from FitnessProfile and the current day's consumed nutrition logs and active orders.
- Unconsumed non-cancelled orders are **planned**; orders confirmed as eaten become **consumed** through idempotent `PATCH /api/orders/:id/consume`. Cancelling an unconsumed order removes it from planned budget; a consumed order cannot be cancelled.
- This endpoint is computed each time from MongoDB. The UI polls relevant endpoints every five seconds and refetches after local save/order actions.
- Menus now snapshot summed nutrition for order lines when orders are placed, and existing custom order snapshots remain unchanged.
- Meal recommendation ranking uses the actual server-derived remaining calorie budget and considers available protein/carbs. If a profile has not been recalculated, user is directed to complete the profile rather than being shown 2,000 calories.
- Order consumption requires the order to be Ready, Completed or Delivered and be owned by the signed-in user. It does not create an extra NutritionLog, to avoid double counting that order.

## Database migration
Additive Mongoose schema changes only. Existing records preserved. A previously saved profile without new calculated fields requires re-saving once to derive correct targets. New order fields default to null; historical menu orders may not have nutrition snapshots and are not retroactively estimated. Ingredients with empty image fields may be filled using `npm run seed` (and their existing edited prices remain untouched). No destructive migration or collection deletion.

## Validation and scope
- `node --check server/routes/api.js server/models/index.js server/seed/seed.js` checked in development environment (commands run individually).
- TypeScript JSX parser checked all edited JSX files with **zero parse diagnostics**.
- `node --test server/tests/*.test.js`: **5 tests passed**, including price snapshots, invalid ingredient selection, and calorie calculation for adults.
- `npm install` for frontend could **not** complete because npm registry DNS returned `EAI_AGAIN`; Vite production build and integrated browser E2E tests could not be run here.
- No running MongoDB Atlas credentials available here, so database operations, authentication and actual order creation could **not** be verified end-to-end. This does **not** constitute a fully certified integration.

## Remaining work / known limits
1. Run both clients with their real `.env` settings and MongoDB connection; test registration, customer and admin login, order management and consumption end to end.
2. Atlas transactions used in the existing custom-order endpoint require a replica set (Atlas clusters normally support this).
3. Photo URLs are external and may not always match every ingredient exactly; a local generic SVG fallback is provided. Review each image and replace URLs with verified ingredient photography in Admin.
4. Legacy weekly planner stores additional ingredients as annotations without price/nutrition; only Builder items participate in computed orders.
5. Legacy menu cart checkout and custom order submission use separate existing APIs, with a common nutrition budget but distinct workflows.
6. Some unmodified legacy controls still use a global, non-side-screen inline notice instead of field-specific feedback. Detailed E2E interaction and accessibility checks remain outstanding.
7. Historical orders placed before this patch without nutrition snapshots are excluded from nutrition totals; historical target backfill was intentionally avoided to prevent inaccurate data.
