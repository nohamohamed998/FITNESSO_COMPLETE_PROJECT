# FITNESSO AI – Integration report (26 Nov 2026)

## Scope
This package is based on the existing `FITNESSO_LOGIN_CONNECTION_FIXED_FINAL.zip` project. React/Vite, Express, MongoDB, login, orders, cart, admin, calorie tracking and the existing UI remain in place. An optional Python/FastAPI service receives **only** MongoDB-backed ingredient/menu content and the authenticated user's nutrition profile from the Express backend.

## Modified or added files
- `server/models/index.js`: optional health conditions; nullable extra nutrition values for meals/ingredients; dietary tags for ingredients. Existing documents remain valid. No destructive migration or seed operation.
- `server/routes/api.js`: authenticated `/api/ai/recommendations` and `/api/ai/analyze`, additional validated profile and admin nutrition fields. The AI routes query MongoDB themselves; clients cannot submit imaginary meal prices or inventory.
- `server/services/aiBridge.js`: optional 3.5s-timeout bridge to FastAPI. Failed AI calls return a friendly 503; authentication, cart and orders have no dependency on the AI service.
- `server/.env.example`: `AI_SERVICE_URL` example. **Do not put real passwords in the ZIP**; use a private `.env` on your device.
- `client/src/App.jsx`: Health Profile fields inside Fitness Profile; Recommended For You inside Menu. Existing menu items and cart actions retained.
- `client/src/components/FitnessoExtras.jsx`: debounced Build a Meal health analysis, Apply/Keep controls; additional admin meal and ingredient nutritional inputs.
- `client/src/index.css`: narrowly scoped CSS using existing white/green/card design.
- `ai_service/main.py`: deterministic hybrid recommender with content-based cosine similarity and health-rule penalties; safe-allergen filtering; ingredient-specific serving suggestions; no paid APIs or training claim.
- `ai_service/requirements.txt`, `ai_service/test_ai.py`: dependencies and regression tests.

## Algorithm
1. Express obtains profile/budget and only active MongoDB documents; never trusts catalog information from the browser.
2. Unknown allergy metadata excludes menu recommendations when the user has any allergen restriction. Cross-contact remains possible even with metadata.
3. Feature vector contains calories, protein, carbs and fat, normalized against estimated per-meal targets; a hand-computed cosine similarity ranks nutritional fit (no model trained).
4. Health rules apply additive score penalties and generate explainable text: excessive added sugar/carbs (diabetes); sodium (hypertension); saturated fat (high cholesterol); large portions (weight goals).
5. Missing nutrition measurements are **unknown**, not zero. Missing essential menu macros exclude ranking; missing sodium/sugar generates warnings, not fabricated low-sodium/low-sugar claims.
6. Custom-meal endpoint analyzes only selected real ingredients and suggests portion reductions. **Changes are never applied without a click.** The browser recomputes existing live totals, while orders are still recalculated independently in Express.
7. Heuristic cutoffs are educational ranking rules, not clinical thresholds or medical guarantees; medically supervised diets should take priority.

## Run on Windows (three terminals)
1. Unzip project. Keep old data and `.env` backups. Copy *your existing* `server/.env` into the new `server` folder; ensure its `JWT_SECRET` is a non-empty long unique key, and MongoDB settings are correct. Add `AI_SERVICE_URL=http://127.0.0.1:8001` if needed.
2. AI (Python 3.10+):
   ```bat
   cd FITNESSO_COMPLETE_PROJECT\ai_service
   py -m venv .venv
   .venv\Scripts\activate
   pip install -r requirements.txt
   uvicorn main:app --host 127.0.0.1 --port 8001
   ```
3. Server: `cd FITNESSO_COMPLETE_PROJECT\server`, then `npm install` and `npm run dev`.
4. Client: `cd FITNESSO_COMPLETE_PROJECT\client`, then `npm install` and `npm run dev`.
5. `http://localhost:5173/api/health` should show connected; `http://127.0.0.1:8001/health` should show AI available.
6. Save Health Profile under `/profile`, then use `/menu` and Build a Meal. If AI is stopped, other functionality continues.

## Data and migration
Mongoose adds optional fields at runtime; **no mandatory database migration**. Do not seed an existing production database without reviewing its effects. Previously saved meals/ingredients will have unknown sugar/sodium/fiber/saturated-fat values until an admin verifies and fills them in. Admins should enter actual verified per-100-g amounts and complete allergy labels. Do **not** set missing allergen information to `none` without verification.

## Executed tests (environment here)
- `pytest -q` under `ai_service`: **5 passed** (allergy exclusion, unknown allergen exclusion, diabetes suggestion, unknown nutrition, multiple conditions).
- `node --test server/tests/*.test.js`: **11 passed** (existing business-logic tests).
- `node --check server/routes/api.js` and `node --check server/models/index.js`: passed.
- `python -m py_compile ai_service/main.py`: passed.
- Frontend `npm install`: **failed** because DNS request to `registry.npmjs.org` returned `EAI_AGAIN`; so **frontend build was not run**.
- MongoDB live connection, UI/browser interactions, cross-service end-to-end ordering/admin status/payment were **not verified in this environment**; they need verification against your own MongoDB account. No claims of successful E2E testing are made.

## Important limitations
- No supervised ML model has been trained; ranking is deterministic hybrid content-based similarity + rules.
- No external food nutrition database, clinically verified ingredient metadata or cross-contamination guarantees are provided.
- The AI currently suggests portion adjustments; alternatives are not automatically inserted into meals, to avoid guessing ingredient availability or allergy safety. Existing Build a Meal catalog remains authoritative.
- For development use only until secrets, network isolation, medical wording and existing order/payment flows are independently reviewed and end-to-end verified.
