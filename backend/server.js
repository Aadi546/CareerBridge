import 'dotenv/config';
import app from './app.js';
import { connectDB, closeDB } from './config/db.js';

const port = Number(process.env.PORT || 5000);

let server;
try {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters.');
  }
  // Do not accept requests until MongoDB is connected and indexes are ready.
  await connectDB();
  server = app.listen(port, () => console.log(`CareerBridge API: http://localhost:${port}`));
  server.on('error', async (error) => {
    console.error(`Server failed: ${error.code || 'unknown error'}`);
    await closeDB();
    process.exitCode = 1;
  });
} catch {
  // Connection errors can include credentials; never print the URI or raw error.
  console.error('Startup failed. Run npm run db:start and check backend/.env (including a JWT_SECRET of at least 32 characters) and MongoDB availability.');
  process.exitCode = 1;
}

async function shutdown() {
  if (server) await new Promise((resolve) => server.close(resolve));
  await closeDB();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
