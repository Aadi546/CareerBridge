import { MongoClient } from 'mongodb';

let client;
let db;

// One shared client is reused by every controller in later stages.
export async function connectDB() {
  if (db) return db;
  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes('YOUR_CLUSTER') || uri.includes('USERNAME')) {
    throw new Error('Set MONGODB_URI in backend/.env to your MongoDB connection string.');
  }
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const database = client.db(process.env.MONGODB_DB || 'CareerBridge');
    await database.command({ ping: 1 });
    await database.collection('users').createIndex({ email: 1 }, { unique: true });
    await database.collection('applications').createIndex(
      { applicantId: 1, jobId: 1 }, { unique: true },
    );
    await database.collection('jobs').createIndex({ providerId: 1, createdAt: -1 });
    await database.collection('jobs').createIndex({ status: 1, deadline: 1 });
    await database.collection('applications').createIndex({ providerId: 1, appliedAt: -1 });
    db = database;
    console.log('MongoDB connected');
    return db;
  } catch (error) {
    await client.close();
    client = undefined;
    throw error;
  }
}

export function getCollections() {
  if (!db) throw new Error('Database has not connected yet.');
  return {
    users: db.collection('users'),
    jobs: db.collection('jobs'),
    applications: db.collection('applications'),
  };
}

export async function closeDB() {
  if (client) await client.close();
  client = undefined;
  db = undefined;
}

// Replica-set transactions keep applying, closing, and deleting consistent under concurrent requests.
export async function withTransaction(work) {
  if (!client) throw new Error('Database has not connected yet.');
  const session = client.startSession();
  try { return await session.withTransaction(() => work(session)); }
  finally { await session.endSession(); }
}
