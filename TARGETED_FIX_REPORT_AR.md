# FITNESSO – Targeted Regression Repair (2026-12-04)

## Baseline and backup

Base ZIP: `FITNESSO_FIND_MY_MEALS_AI_REPAIRED.zip`. Original source ZIP kept unchanged as backup. The older supplied `fitnesso_final_v13(1).zip` and `FITNESSO_DYNAMIC_VOICE_MENU_FIXED.zip` were inspected for the stable AI source. `ai_service/main.py` and `ai_service/requirements.txt` were byte-for-byte identical across those archives and the baseline. No AI algorithm, command-processing, or recommendation logic was replaced.

## Changes limited to the three requested areas

1. AI: `ai_service/START_AI_CLEAN.cmd` now creates its own fresh `.venv_fitnesso_stable` and starts the original FastAPI service using isolated Python (`-I`). This avoids contamination by globally installed OpenTelemetry instrumentation involved in the user's `get_logger()` error. The file `ai_service/main.py` is unchanged.
2. Numeric input: `client/src/services/nonNegativeInput.js` normalizes `089`→`89`, preserves an empty value while editing and decimals, and exposes submit validation. `client/src/components/FitnessoExtras.jsx` postpones numeric conversion until valid Admin meal/ingredient form submission. Existing formulas and API routes are unchanged.
3. Error display: `client/src/services/apiMessage.js`, `client/src/App.jsx`, `client/src/components/VoiceAssistant.jsx`, `client/src/components/FitnessoExtras.jsx`, `server/middleware/errors.js`, and the two AI failure handlers in `server/routes/api.js`. Raw backend error messages are not shown in standard UI failure branches; HTTP error middleware maps thrown exceptions to friendly JSON while retaining developer logs. The AI handlers now write internal failures to server logs; responses remain friendly. No authentication or order behavior was intentionally changed.

### Additional tests
`client/src/services/nonNegativeInput.test.js`, `client/src/services/apiMessage.test.js`, and `server/tests/errorSanitization.test.js`.

## Tests actually performed in the isolated build environment
- Python AI pytest: 24 passed.
- FastAPI health route through TestClient: HTTP 200.
- `uvicorn main:app --app-dir .` with Python isolated mode: started and shut down normally (smoke test using available environment Python).
- Focused Node tests (non-negative values and safe API messages): 6 passed.
- Backend error sanitization tests: 2 passed.
- React JSX syntax parsed with TypeScript parser: 0 parse diagnostics for modified JSX modules.
- Node `--check`: passed for modified backend JS modules.
- Full client tests: 56 passed, 1 failed because `axios` is not installed here. Full backend tests: 52 passed, 3 failed due to missing npm dependencies such as `express`. Attempted npm offline installation, which failed because dependency tarballs were not cached.
- NOT tested: complete Vite production build, real MongoDB logins/transactions, live Chrome microphone, production audio recognition, or AI failure/recovery in the user's Windows environment. No such test is claimed as passed.

## Windows startup (three separate VS Code windows)

The following commands assume each terminal is already open in the corresponding `ai_service`, `server`, or `client` directory.

AI (first and later launches): double-click `ai_service/START_AI_CLEAN.cmd` from Windows Explorer; the first launch needs internet access to install Python dependencies into the isolated `.venv_fitnesso_stable`.

Backend, from `server`:
```
npm install
npm run dev
```

Frontend, from `client`:
```
npm install
npm run dev
```

For subsequent Node launches, omit `npm install` if dependencies are still present.

Put your existing MongoDB URI, JWT secret, admin credentials, and `AI_SERVICE_URL=http://127.0.0.1:8001` in `server/.env` on your own device. Do not add real `.env` files to the ZIP. Do not run seed or reset-admin against the existing DB. Keep all three windows open.

## Remaining limitations
- The initial cause of the OpenTelemetry conflict is inferred from user terminal error and library environment; actual working Windows environment and package versions were not available to reproduce it.
- A fresh isolated Python environment should avoid that external conflict, but cannot guarantee every installation will work on every Windows machine.
- Advanced frontend integration checks require installing dependencies, starting all services and using an isolated test account and DB.
