# FITNESSO

FITNESSO is a local restaurant ordering and nutrition project. It includes a customer menu, meal details, a custom meal builder, a Fitness Profile, and a restaurant admin dashboard.

## Run the project on Windows

Open the `FITNESSO_COMPLETE_PROJECT` folder in VS Code. Run the commands below from that folder using a **Command Prompt (cmd)** terminal.

### 1. Check MongoDB and the server settings

Start the local MongoDB Community Server service. In `server/.env`, check these settings:

```ini
MONGODB_URI=mongodb://127.0.0.1:27017/fitnesso_restored
AI_SERVICE_URL=http://127.0.0.1:8001
```

Keep your existing `JWT_SECRET` private. The API selects the database named in the URI and accepts loopback MongoDB connections only. The restored database already contains the project data and indexes. **Skip seeding when using the restored database.** Sign in to the admin dashboard with an existing administrator account.

### 2. Install dependencies once

With internet access and Node.js/npm installed, run:

```cmd
npm run install:all
```

Skip installation if the dependencies are already installed.

### 3. Start the website

```cmd
npm run dev
```

Open [FITNESSO](http://localhost:5173/). Check [API health](http://localhost:5173/api/health) for `database: connected` and `databaseName: fitnesso_restored`. Vite serves the website on port 5173 and forwards API calls to Express on port 5000.

If the website is already running, reuse it. If `npm` reports a missing `package.json`, check that the terminal is inside `FITNESSO_COMPLETE_PROJECT`. An `EADDRINUSE` error means another process is already listening on the port.

### 4. Optional local AI service

For full meal recommendations and custom meal analysis, use a second terminal. If the Python environment is missing, create it and install the packages while online:

```cmd
cd ai_service
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

To run the service from the project folder, including when offline:

```cmd
cd ai_service
.\.venv\Scripts\python.exe -I -m uvicorn main:app --app-dir . --host 127.0.0.1 --port 8001
```

Check [AI health](http://127.0.0.1:8001/health). The server can show basic local meal rankings for profiles without dietary restrictions when Python is unavailable. Full analysis and restriction-aware AI recommendations use the local Python service.

## Offline presentation checklist

- Disconnect from the internet after setup and verify the website and both health endpoints on localhost.
- Use the existing customer and admin accounts. Registration, meal management, profile saves, the cart, and orders use the local database. Online payment is simulated.
- Open **Ask FITNESSO** and type a command. Try `Add two Mango Protein Smoothies to my bag`, `Show me Healthy Desserts`, or `السن 20` followed by **Confirm**. Orders require a separate confirmation. Arabic and English microphone modes are selected manually. Browser speech recognition may need internet access. The typed commands are the offline fallback.
- Save profile fields individually. Age, height, and weight are needed together to calculate nutrition targets. Health Profile options are Diabetes, High Blood Pressure, High Cholesterol, and Food Allergies.
- For meal images that work offline, put the file in `client/public/menu-food` and use a path such as `/menu-food/new-meal.jpg` in the admin image field. External image URLs need internet access.

## Project layout

| Folder | Role |
| --- | --- |
| `client/` | React and Vite frontend, Ask FITNESSO |
| `server/` | Express API, MongoDB models, JWT authentication, and admin operations |
| `ai_service/` | Local FastAPI service for nutritional rankings and meal analysis |

## Checks

From the project folder:

```cmd
npm test
npm run build
```

To run Python tests from `ai_service`:

```cmd
.\.venv\Scripts\python.exe -m pytest
```
