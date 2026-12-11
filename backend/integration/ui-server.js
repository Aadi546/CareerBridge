import { fileURLToPath } from 'node:url';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import app from '../app.js';
import { connectDB, closeDB } from '../config/db.js';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Only the browser test launches this isolated, real database server.
const replica = await MongoMemoryReplSet.create({ binary: { version: '7.0.24', downloadDir: fileURLToPath(new URL('../.cache/mongodb', import.meta.url)) }, replSet: { count: 1, storageEngine: 'wiredTiger' } });
process.env.MONGODB_URI = replica.getUri();
process.env.MONGODB_DB = 'CareerBridgeBrowserTests';
process.env.JWT_SECRET = 'browser-test-secret-not-for-production-123456789';
const resumeDirectory = await mkdtemp(join(tmpdir(), 'careerbridge-ui-resumes-'));
process.env.RESUME_DIR = resumeDirectory;
await connectDB();
const server = app.listen(0, '127.0.0.1', () => process.send?.({ port: server.address().port }));
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await closeDB(); await replica.stop();
  if (!resumeDirectory.startsWith(join(tmpdir(), 'careerbridge-ui-resumes-'))) throw new Error('Unexpected test resume directory.');
  await rm(resumeDirectory, { recursive: true, force: true });
  process.exit(0);
}
process.on('message', message => { if (message === 'stop') stop(); });
process.once('disconnect', stop);
process.once('SIGTERM', stop);
