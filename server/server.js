import './config/env.js';
import app from './app.js';
import { connectDB } from './config/db.js';
// A bug in one request must not stop the whole API: log it and keep serving.
process.on('unhandledRejection', reason => console.error('[UNHANDLED REJECTION]', reason));
process.on('uncaughtException', error => console.error('[UNCAUGHT EXCEPTION]', error));
const port = process.env.PORT || 5000;
try {
  await connectDB();
  global.dbReady = true;
  app.listen(port, () => console.log(`FITNESSO API running at http://localhost:${port}`));
} catch (err) {
  global.dbReady = false;
  console.error('[STARTUP FAILED] Cannot start API:', err.message);
  console.error('Check server/.env, the local MongoDB service and that the API port is free.');
  process.exitCode = 1;
}
