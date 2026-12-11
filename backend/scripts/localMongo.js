import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';

// A dedicated local instance keeps this project's data separate from other MongoDB services.
const backend = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dbPath = join(backend, '.data', 'mongodb');
const port = 27018;
const replicaSet = 'careerbridge-local';
const directUri = `mongodb://127.0.0.1:${port}/?directConnection=true`;
const appUri = `mongodb://127.0.0.1:${port}/CareerBridge?replicaSet=${replicaSet}`;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const normalize = path => resolve(path).toLowerCase();

function findMongod() {
  if (process.env.MONGOD_PATH) return process.env.MONGOD_PATH;
  if (process.platform === 'win32') {
    const root = join(process.env.ProgramFiles || 'C:\\Program Files', 'MongoDB', 'Server');
    const versions = existsSync(root) ? readdirSync(root).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })) : [];
    // Prefer the installed 8.0 LTS branch when available.
    const candidates = ['8.0', ...versions.filter(version => version !== '8.0')];
    for (const version of candidates) {
      const binary = join(root, version, 'bin', 'mongod.exe');
      if (existsSync(binary)) return binary;
    }
    const result = spawnSync('where.exe', ['mongod'], { encoding: 'utf8', windowsHide: true });
    if (result.status === 0) return result.stdout.trim().split(/\r?\n/)[0];
  } else {
    const result = spawnSync('which', ['mongod'], { encoding: 'utf8' });
    if (result.status === 0) return result.stdout.trim();
  }
  throw new Error('Install MongoDB Community Server or set MONGOD_PATH to the mongod executable.');
}

async function connect() {
  const client = new MongoClient(directUri, { serverSelectionTimeoutMS: 700, connectTimeoutMS: 700 });
  try { await client.connect(); return client; }
  catch (error) { await client.close(); throw error; }
}

async function assertProjectInstance(client) {
  const { parsed } = await client.db('admin').command({ getCmdLineOpts: 1 });
  const configuredSet = parsed.replication?.replSetName || parsed.replication?.replSet;
  if (!parsed.storage?.dbPath || normalize(parsed.storage.dbPath) !== normalize(dbPath) || configuredSet !== replicaSet) {
    throw new Error(`Port ${port} is used by another MongoDB instance. It has been left unchanged.`);
  }
}

async function ensureReady(client) {
  await assertProjectInstance(client);
  try { await client.db('admin').command({ replSetGetStatus: 1 }); }
  catch (error) {
    if (error.code !== 94) throw error;
    await client.db('admin').command({ replSetInitiate: { _id: replicaSet, members: [{ _id: 0, host: `127.0.0.1:${port}` }] } });
  }
  const until = Date.now() + 45000;
  while (Date.now() < until) {
    const hello = await client.db('admin').command({ hello: 1 });
    if (hello.isWritablePrimary) return;
    await delay(500);
  }
  throw new Error('MongoDB did not become writable. Check the project database log.');
}

async function start() {
  let client;
  try { client = await connect(); } catch { /* No reachable instance: start the project database. */ }
  if (client) {
    try {
      await ensureReady(client);
      console.log(`Local MongoDB is already running.\n${appUri}`);
      return;
    } finally { await client.close(); }
  }
  mkdirSync(dbPath, { recursive: true });
  const child = spawn(findMongod(), [
    '--dbpath', dbPath, '--bind_ip', '127.0.0.1', '--port', String(port),
    '--replSet', replicaSet, '--logpath', join(dbPath, 'mongod.log'), '--logappend',
  ], { detached: true, windowsHide: true, stdio: 'ignore' });
  let launchError;
  let exited = false;
  child.on('error', error => { launchError = error; });
  child.on('exit', () => { exited = true; });
  child.unref();
  const until = Date.now() + 45000;
  while (Date.now() < until) {
    if (launchError) throw new Error(`Cannot launch mongod: ${launchError.message}`);
    if (exited) throw new Error(`MongoDB exited. See ${join(dbPath, 'mongod.log')}.`);
    try { client = await connect(); break; } catch { await delay(300); }
  }
  if (!client) throw new Error(`MongoDB startup timed out. See ${join(dbPath, 'mongod.log')}.`);
  try {
    await ensureReady(client);
    console.log(`Local MongoDB started (persistent, single-node replica set).\nData: ${dbPath}\n${appUri}`);
  } finally { await client.close(); }
}

async function stop() {
  let client;
  try { client = await connect(); }
  catch { console.log('Project local MongoDB is not reachable.'); return; }
  try {
    await assertProjectInstance(client);
    const { pid } = await client.db('admin').command({ serverStatus: 1 });
    try { await client.db('admin').command({ shutdown: 1, timeoutSecs: 10 }); }
    catch (error) {
      // A successful shutdown closes the connection before a response arrives.
      if (!['MongoNetworkError', 'MongoServerSelectionError'].includes(error.name)) throw error;
    }
    const until = Date.now() + 20000;
    while (Date.now() < until) {
      try { process.kill(pid, 0); }
      catch (error) {
        if (error.code === 'ESRCH') { console.log('Local MongoDB stopped. Stored project data is preserved.'); return; }
        throw error;
      }
      await delay(200);
    }
    throw new Error('MongoDB is still shutting down. Check its log before starting it again.');
  } finally { await client.close(); }
}

try {
  const action = process.argv[2] || 'start';
  if (action === 'start') await start();
  else if (action === 'stop') await stop();
  else throw new Error('Usage: node scripts/localMongo.js start|stop');
} catch (error) { console.error(error.message); process.exitCode = 1; }
