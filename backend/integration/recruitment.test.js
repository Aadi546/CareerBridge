import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { ObjectId } from 'mongodb';
import bcrypt from 'bcryptjs';
import { readFile, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import app from '../app.js';
import { connectDB, closeDB, getCollections } from '../config/db.js';

// This starts an actual mongod replica set, not a mock or production fallback.
test('full recruitment workflow against real MongoDB', { timeout: 300000 }, async t => {
  const replica = await MongoMemoryReplSet.create({
    binary: { version: '7.0.24', downloadDir: fileURLToPath(new URL('../.cache/mongodb', import.meta.url)) },
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  let server;
  const resumeDirectory = await mkdtemp(join(tmpdir(), 'careerbridge-api-resumes-'));
  process.env.RESUME_DIR = resumeDirectory;
  try {
    process.env.MONGODB_URI = replica.getUri();
    process.env.MONGODB_DB = 'CareerBridgeIntegration';
    process.env.JWT_SECRET = 'integration-test-secret-not-for-production-123456';
    await connectDB();
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const pdf = await readFile(new URL('../tests/fixtures/resume.pdf', import.meta.url));
    const docx = await readFile(new URL('../tests/fixtures/resume.docx', import.meta.url));
    const applicantDetails = { name: 'Ada Applicant', email: 'ada-contact@example.com', phone: '+91 98765 43210', education: 'B.Tech', college: 'University', graduationYear: '2027', skills: ['React', 'MongoDB'], experience: 'College project', coverNote: 'I would like to join your team.' };
    function form(body, { details = applicantDetails, file = pdf, filename = 'resume.pdf', omitResume = false } = {}) {
      const data = new FormData();
      for (const [key, value] of Object.entries(body)) data.append(key, value);
      data.append('applicantDetails', JSON.stringify(details));
      if (!omitResume) data.append('resume', new Blob([file]), filename);
      return data;
    }
    async function request(path, { method = 'GET', token, body, status = 200 } = {}) {
      const multipart = path === '/applications' && body;
      const response = await fetch(base + '/api' + path, {
        method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body && !multipart ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: multipart ? form(body) : JSON.stringify(body) } : {}),
      });
      const data = await response.json();
      assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(data)}`);
      return data;
    }
    const register = (email, role) => request('/auth/register', { method: 'POST', body: { name: role, email, password: 'TestPassword123!', role }, status: 201 });
    const provider = await register('provider@example.com', 'provider');
    const otherProvider = await register('other-provider@example.com', 'provider');
    const applicant = await register('applicant@example.com', 'applicant');
    const otherApplicant = await register('other-applicant@example.com', 'applicant');
    let native = getCollections();
    const jobBody = { title: 'React developer', company: 'Bridge Labs', description: 'Build accessible React apps.', type: 'Internship', location: 'Bengaluru', requiredSkills: ['React', 'JavaScript'], eligibility: 'Students and graduates', salaryOrStipend: '₹20,000 / month', deadline: '2099-12-31', status: 'Open' };
    let job;
    let application;

    await t.test('registration, password hashing, login and profile persistence', async () => {
      const stored = await native.users.findOne({ email: 'applicant@example.com' });
      assert.notEqual(stored.password, 'TestPassword123!');
      assert.ok(await bcrypt.compare('TestPassword123!', stored.password));
      assert.equal(applicant.user.password, undefined);
      await request('/auth/login', { method: 'POST', body: { email: 'APPLICANT@example.com', password: 'TestPassword123!' } });
      await request('/auth/login', { method: 'POST', body: { email: 'applicant@example.com', password: 'wrong' }, status: 401 });
      await request('/auth/register', { method: 'POST', body: { name: 'Duplicate', email: 'APPLICANT@example.com', password: 'TestPassword123!', role: 'provider' }, status: 409 });
      await request('/users/profile', { method: 'PUT', token: applicant.token, body: { name: 'Ada Applicant', applicantProfile: { education: 'B.Tech', college: 'University', graduationYear: '2027', phone: '+91 98765 43210', skills: ['React', 'MongoDB'] } } });
      assert.equal((await request('/users/profile', { token: applicant.token })).user.applicantProfile.college, 'University');
      await request('/users/profile', { method: 'PUT', token: provider.token, body: { name: 'Hiring Manager', companyProfile: { companyName: 'Bridge Labs', description: 'Software company', website: 'https://example.com', location: 'Bengaluru' } } });
      assert.equal((await request('/users/profile', { token: provider.token })).user.companyProfile.companyName, 'Bridge Labs');
      await request('/users/profile', { method: 'PUT', token: applicant.token, body: { name: 'Ada', role: 'provider', applicantProfile: {} }, status: 400 });
      await request('/provider/dashboard', { token: applicant.token, status: 403 });
    });

    await t.test('job CRUD, combined filters and owner authorization', async () => {
      await request('/jobs', { method: 'POST', token: applicant.token, body: jobBody, status: 403 });
      job = (await request('/jobs', { method: 'POST', token: provider.token, body: jobBody, status: 201 })).job;
      assert.equal((await request(`/jobs/${job._id}`, { token: applicant.token })).job.title, jobBody.title);
      assert.equal((await request('/jobs?search=React&type=Internship&location=Bengaluru', { token: applicant.token })).jobs.length, 1);
      assert.equal((await request('/jobs?search=React.*', { token: applicant.token })).jobs.length, 0);
      assert.equal((await request('/jobs/my/jobs', { token: otherProvider.token })).jobs.length, 0);
      await request(`/jobs/${job._id}`, { method: 'PUT', token: otherProvider.token, body: jobBody, status: 404 });
      await request(`/jobs/${job._id}`, { method: 'DELETE', token: otherProvider.token, status: 404 });
      await request(`/jobs/${job._id}`, { method: 'PUT', token: provider.token, body: { ...jobBody, title: 'React engineer' } });
      const disposable = (await request('/jobs', { method: 'POST', token: provider.token, body: jobBody, status: 201 })).job;
      assert.equal((await request(`/jobs/${disposable._id}`, { method: 'DELETE', token: provider.token })).closed, false);
      await request(`/jobs/${disposable._id}`, { token: applicant.token, status: 404 });
      await request('/jobs/bad-id', { token: applicant.token, status: 400 });
    });

    await t.test('applications persist, are unique, and cannot impersonate another user', async () => {
      await request('/applications', { method: 'POST', token: provider.token, body: { jobId: job._id }, status: 403 });
      await request('/applications', { method: 'POST', token: applicant.token, body: { jobId: job._id, applicantId: otherApplicant.user._id }, status: 400 });
      application = (await request('/applications', { method: 'POST', token: applicant.token, body: { jobId: job._id }, status: 201 })).application;
      assert.equal(application.applicantId, applicant.user._id);
      await request('/applications', { method: 'POST', token: applicant.token, body: { jobId: job._id }, status: 409 });
      assert.equal((await request('/applications/my', { token: applicant.token })).applications[0].job.title, 'React engineer');
      assert.equal((await request('/applications/my', { token: otherApplicant.token })).applications.length, 0);
      const received = await request(`/applications/received?jobId=${job._id}`, { token: provider.token });
      assert.equal(received.applications[0].applicantDetails.name, 'Ada Applicant');
      assert.deepEqual(received.applications[0].applicantDetails.skills, ['React', 'MongoDB']);
      assert.equal(received.applications[0].applicant, undefined);
      await request(`/applications/received?jobId=${job._id}`, { token: otherProvider.token, status: 404 });
      assert.equal((await request('/applications/received', { token: otherProvider.token })).applications.length, 0);
      assert.equal((await request('/jobs/my/jobs', { token: provider.token })).jobs[0].applicantCount, 1);
    });

    await t.test('only the job owner can change valid application statuses; dashboards use real data', async () => {
      await request(`/applications/${application._id}/status`, { method: 'PUT', token: otherProvider.token, body: { status: 'Selected' }, status: 404 });
      await request(`/applications/${application._id}/status`, { method: 'PUT', token: applicant.token, body: { status: 'Selected' }, status: 403 });
      await request(`/applications/${application._id}/status`, { method: 'PUT', token: provider.token, body: { status: 'Unknown' }, status: 400 });
      for (const status of ['Under Review', 'Shortlisted', 'Selected', 'Rejected', 'Shortlisted']) {
        await request(`/applications/${application._id}/status`, { method: 'PUT', token: provider.token, body: { status } });
      }
      const mine = (await request('/applicant/dashboard', { token: applicant.token })).stats;
      assert.equal(mine['Total applications'], 1); assert.equal(mine.Shortlisted, 1);
      const company = (await request('/provider/dashboard', { token: provider.token })).stats;
      assert.equal(company['Total jobs posted'], 1); assert.equal(company['Applications received'], 1); assert.equal(company['Shortlisted applicants'], 1);
    });

    await t.test('closed and expired jobs reject applications; deleting with applications preserves history', async () => {
      assert.equal((await request(`/jobs/${job._id}`, { method: 'DELETE', token: provider.token })).closed, true);
      assert.equal((await request(`/jobs/${job._id}`, { token: applicant.token })).job.status, 'Closed');
      await request('/applications', { method: 'POST', token: otherApplicant.token, body: { jobId: job._id }, status: 409 });
      assert.equal((await request('/applications/my', { token: applicant.token })).applications.length, 1);
      assert.equal((await request('/jobs', { token: applicant.token })).jobs.length, 0);
      await request(`/jobs/${job._id}`, { method: 'PUT', token: provider.token, body: jobBody });
      await native.jobs.updateOne({ _id: new ObjectId(job._id) }, { $set: { deadline: new Date('2000-01-01') } });
      await request('/applications', { method: 'POST', token: otherApplicant.token, body: { jobId: job._id }, status: 409 });
      assert.equal((await request('/jobs', { token: applicant.token })).jobs.length, 0);
    });

    await t.test('concurrent duplicate applications produce exactly one document', async () => {
      const concurrentJob = (await request('/jobs', { method: 'POST', token: provider.token, body: jobBody, status: 201 })).job;
      const responses = await Promise.all([1, 2].map(() => fetch(base + '/api/applications', { method: 'POST', headers: { Authorization: `Bearer ${applicant.token}` }, body: form({ jobId: concurrentJob._id }) })));
      assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
      assert.equal(await native.applications.countDocuments({ jobId: new ObjectId(concurrentJob._id) }), 1);
      assert.equal((await native.jobs.findOne({ _id: new ObjectId(concurrentJob._id) })).applicationCount, 1);
    });

    await t.test('concurrent apply and delete never leave an orphaned application', async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const raceJob = (await request('/jobs', { method: 'POST', token: provider.token, body: jobBody, status: 201 })).job;
        const [applied, deleted] = await Promise.all([
          fetch(base + '/api/applications', { method: 'POST', headers: { Authorization: `Bearer ${applicant.token}` }, body: form({ jobId: raceJob._id }) }),
          fetch(base + `/api/jobs/${raceJob._id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${provider.token}` } }),
        ]);
        assert.equal(deleted.status, 200);
        assert.ok([201, 404, 409].includes(applied.status));
        const count = await native.applications.countDocuments({ jobId: new ObjectId(raceJob._id) });
        const remainingJob = await native.jobs.findOne({ _id: new ObjectId(raceJob._id) });
        if (count) { assert.ok(remainingJob); assert.equal(remainingJob.status, 'Closed'); }
        else assert.equal(remainingJob, null);
      }
    });
    await t.test('resume downloads are private and snapshots survive profile edits and reconnection', async () => {
      for (const token of [applicant.token, provider.token]) {
        const response = await fetch(base + `/api/applications/${application._id}/resume`, { headers: { Authorization: `Bearer ${token}` } });
        assert.equal(response.status, 200);
        assert.deepEqual(Buffer.from(await response.arrayBuffer()), pdf);
        assert.equal(response.headers.get('cache-control'), 'private, no-store');
      }
      for (const token of [otherApplicant.token, otherProvider.token, undefined]) {
        const response = await fetch(base + `/api/applications/${application._id}/resume`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        assert.equal(response.status, token ? 404 : 401);
      }
      assert.equal(application.resume.storageName, undefined);
      assert.equal((await request('/users/profile', { token: applicant.token })).user.email, 'applicant@example.com');
      await request('/users/profile', { method: 'PUT', token: applicant.token, body: { name: 'Changed Profile', applicantProfile: { education: 'Changed Education', skills: ['Changed skill'] } } });
      await closeDB(); await connectDB();
      native = getCollections();
      const saved = (await request('/applications/my', { token: applicant.token })).applications.find(item => item._id === application._id);
      assert.deepEqual(saved.applicantDetails, applicantDetails);
      assert.equal((await fetch(base + `/api/applications/${application._id}/resume`, { headers: { Authorization: `Bearer ${provider.token}` } })).status, 200);
    });

    await t.test('upload validation, DOCX support, failed-file cleanup and legacy history', async () => {
      const uploadJob = (await request('/jobs', { method: 'POST', token: provider.token, body: jobBody, status: 201 })).job;
      const filesBefore = (await readdir(resumeDirectory)).length;
      for (const [options, status] of [[{ omitResume: true }, 400], [{ details: { ...applicantDetails, skills: [] } }, 400], [{ file: Buffer.from('not PDF') }, 400], [{ file: Buffer.alloc(5 * 1024 * 1024 + 1) }, 413], [{ file: pdf, filename: 'resume.exe' }, 400], [{ file: pdf, filename: 'resume.docx' }, 400]]) {
        const response = await fetch(base + '/api/applications', { method: 'POST', headers: { Authorization: `Bearer ${otherApplicant.token}` }, body: form({ jobId: uploadJob._id }, options) });
        assert.equal(response.status, status, await response.text());
      }
      assert.equal((await readdir(resumeDirectory)).length, filesBefore);
      const response = await fetch(base + '/api/applications', { method: 'POST', headers: { Authorization: `Bearer ${otherApplicant.token}` }, body: form({ jobId: uploadJob._id }, { file: docx, filename: 'resume.docx', details: { ...applicantDetails, college: '', graduationYear: '', experience: '', coverNote: '' } }) });
      assert.equal(response.status, 201);
      const saved = (await response.json()).application;
      const download = await fetch(base + `/api/applications/${saved._id}/resume`, { headers: { Authorization: `Bearer ${otherApplicant.token}` } });
      assert.deepEqual(Buffer.from(await download.arrayBuffer()), docx);
      await request('/applications', { method: 'POST', token: otherApplicant.token, body: { jobId: uploadJob._id }, status: 409 });
      assert.equal((await readdir(resumeDirectory)).length, filesBefore + 1);
      const legacyJob = (await request('/jobs', { method: 'POST', token: provider.token, body: jobBody, status: 201 })).job;
      const legacy = await native.applications.insertOne({ applicantId: new ObjectId(otherApplicant.user._id), providerId: new ObjectId(provider.user._id), jobId: new ObjectId(legacyJob._id), status: 'Applied', appliedAt: new Date(), updatedAt: new Date() });
      assert.equal((await request('/applications/received', { token: provider.token })).applications.find(item => item._id === legacy.insertedId.toString()).applicant.name, 'applicant');
      await request(`/applications/${legacy.insertedId}/resume`, { token: provider.token, status: 404 });
      const count = await native.applications.countDocuments({ resume: { $exists: true } });
      assert.equal((await readdir(resumeDirectory)).length, count, 'Rejected and concurrent submissions must not leave orphaned resume files.');
    });
    await t.test('a resume of exactly 5 MB is accepted at the upload boundary', async () => {
      const boundaryJob = (await request('/jobs', { method: 'POST', token: provider.token, body: jobBody, status: 201 })).job;
      const exact = Buffer.alloc(5 * 1024 * 1024, 0x20);
      pdf.copy(exact); Buffer.from('\n%%EOF\n').copy(exact, exact.length - 7);
      const response = await fetch(base + '/api/applications', { method: 'POST', headers: { Authorization: `Bearer ${otherApplicant.token}` }, body: form({ jobId: boundaryJob._id }, { file: exact }) });
      assert.equal(response.status, 201, await response.clone().text());
      assert.equal((await response.json()).application.resume.size, exact.length);
    });
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await closeDB();
    await replica.stop();
    assert.ok(resumeDirectory.startsWith(join(tmpdir(), 'careerbridge-api-resumes-')));
    await rm(resumeDirectory, { recursive: true, force: true });
  }
});
