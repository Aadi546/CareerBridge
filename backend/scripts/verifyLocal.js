import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';

const uri = 'mongodb://127.0.0.1:27018/?replicaSet=careerbridge-local';
const databaseName = `CareerBridgeVerify_${randomBytes(8).toString('hex')}`;
const launcher = fileURLToPath(new URL('./localMongo.js', import.meta.url));
function database(action) {
  execFileSync(process.execPath, [launcher, action], { stdio: 'inherit', windowsHide: true, timeout: 60000 });
}

let client;
try {
  database('start');
  client = new MongoClient(uri);
  await client.connect();
  const db = client.db(databaseName);
  await db.createCollection('checks');
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      await db.collection('checks').insertOne({ _id: 'persistent-marker', value: 1 }, { session });
      await db.collection('checks').updateOne({ _id: 'persistent-marker' }, { $inc: { value: 1 } }, { session });
    });
  } finally { await session.endSession(); }
  await client.close(); client = undefined;
  database('stop');
  database('start');
  client = new MongoClient(uri);
  await client.connect();
  assert.equal((await client.db(databaseName).collection('checks').findOne({ _id: 'persistent-marker' })).value, 2);
  console.log('Passed: local transactions and on-disk persistence across a MongoDB restart.');
} finally {
  if (client) {
    // Only remove the isolated random database created by this verification run.
    if (/^CareerBridgeVerify_[a-f\d]{16}$/.test(databaseName)) await client.db(databaseName).dropDatabase();
    await client.close();
  }
}
