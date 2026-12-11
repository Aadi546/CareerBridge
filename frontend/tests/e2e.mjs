import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { fork, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';

const frontendDir = fileURLToPath(new URL('../', import.meta.url));
const backendDir = fileURLToPath(new URL('../../backend/', import.meta.url));
const output = fileURLToPath(new URL('../test-results/', import.meta.url));
mkdirSync(output, { recursive: true });
let vite;
let browser;
let page;
const backend = fork(fileURLToPath(new URL('../../backend/integration/ui-server.js', import.meta.url)), {
  cwd: backendDir, env: { ...process.env, FRONTEND_URL: 'http://127.0.0.1:5174' }, stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
});
try {
  const { port } = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Test backend startup timed out')), 180000);
    backend.once('message', message => { clearTimeout(timer); resolve(message); });
    backend.once('exit', code => { clearTimeout(timer); reject(new Error(`Test backend exited: ${code}`)); });
  });
  vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5174', '--strictPort'], { cwd: frontendDir, env: { ...process.env, VITE_API_URL: `http://127.0.0.1:${port}/api` }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Vite startup timed out')), 30000);
    vite.stdout.on('data', data => { if (data.toString().includes('127.0.0.1:5174')) { clearTimeout(timer); resolve(); } });
    vite.once('exit', code => { clearTimeout(timer); reject(new Error(`Vite exited: ${code}`)); });
  });
  const executablePath = process.env.BROWSER_PATH || [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].find(path => existsSync(path));
  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const heading = text => page.getByRole('heading', { name: text, exact: true }).waitFor();
  const click = text => page.getByRole('button', { name: text, exact: true }).click();
  async function register(name, email, role) {
    await page.goto('http://127.0.0.1:5174/register');
    await page.getByLabel('Full name', { exact: true }).fill(name);
    await page.getByLabel('Email address', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill('BrowserTest123!');
    await page.getByLabel('I am a').selectOption(role);
    await click('Create account');
    await heading(`Welcome, ${name}.`);
  }
  async function logout() { await click('Log out'); await heading('Log in to CareerBridge'); }
  await page.goto('http://127.0.0.1:5174/provider/jobs');
  await heading('Log in to CareerBridge');
  await register('Taylor Provider', 'provider@browser.test', 'provider');
  await page.getByRole('link', { name: 'Company profile', exact: true }).first().click();
  await page.getByLabel('Company name', { exact: true }).fill('Bridge Labs');
  await page.getByLabel('Company description').fill('Building accessible software.');
  await page.getByLabel('Website', { exact: true }).fill('https://example.com');
  await page.getByLabel('Location', { exact: true }).fill('Bengaluru');
  await click('Save profile');
  await page.getByRole('status').filter({ hasText: 'Profile saved successfully.' }).waitFor();
  await page.getByRole('link', { name: 'Post a job', exact: true }).click();
  await page.getByLabel('Job title', { exact: true }).fill('React Developer Intern');
  await page.getByLabel('Salary / stipend').fill('₹20,000 / month');
  await page.getByLabel('Application deadline (end of day UTC)', { exact: true }).fill('2099-12-31');
  await page.getByLabel('Job description', { exact: true }).fill('Build modern, accessible React applications with our engineering team.');
  await page.getByLabel('Eligibility criteria', { exact: true }).fill('Students and graduates with JavaScript knowledge.');
  await page.getByLabel('Required skills (comma separated, up to 30)', { exact: true }).fill('React, JavaScript, CSS');
  await click('Post opportunity');
  await heading('Manage jobs');
  await heading('React Developer Intern');
  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Job title', { exact: true }).fill('Frontend Developer Intern');
  await click('Save changes');
  await heading('Frontend Developer Intern');
  await logout();

  await register('Alex Applicant', 'applicant@browser.test', 'applicant');
  await page.getByRole('link', { name: 'My profile', exact: true }).first().click();
  await page.getByLabel('Education', { exact: true }).fill('B.Tech Computer Science');
  await page.getByLabel('College / university', { exact: true }).fill('City University');
  await page.getByLabel('Graduation year', { exact: true }).fill('2027');
  await page.getByLabel('Skills', { exact: true }).fill('React, JavaScript');
  await click('Save profile');
  await page.getByRole('status').filter({ hasText: 'Profile saved successfully.' }).waitFor();
  await page.reload();
  await page.getByLabel('Education', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Education', { exact: true }).inputValue(), 'B.Tech Computer Science');
  await page.getByRole('link', { name: 'Browse opportunities', exact: true }).click();
  await page.getByLabel('Title or company').fill('Frontend');
  await page.getByLabel('Employment type').selectOption('Internship');
  await page.getByLabel('Location', { exact: true }).fill('Bengaluru');
  await click('Search');
  await heading('Frontend Developer Intern');
  await page.getByRole('link', { name: 'View opportunity ↗', exact: true }).click();
  await page.getByRole('button', { name: 'Apply now', exact: true }).waitFor();
  await click('Apply now');
  await heading('Apply for Frontend Developer Intern');
  assert.equal(await page.getByLabel('Education *', { exact: true }).inputValue(), 'B.Tech Computer Science');
  assert.equal(await page.getByRole('button', { name: 'Submit application', exact: true }).isDisabled(), true);
  await click('Cancel application');
  await page.getByRole('button', { name: 'Apply now', exact: true }).waitFor();
  const token = await page.evaluate(() => localStorage.getItem('careerbridgeToken'));
  const before = await page.request.get(`http://127.0.0.1:${port}/api/applications/my`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal((await before.json()).applications.length, 0, 'Opening/cancelling the form must not submit');
  await click('Apply now');
  await page.getByLabel('Phone number *', { exact: true }).fill('+91 98765 43210');
  await page.getByLabel('Contact email *', { exact: true }).fill('alex-contact@browser.test');
  await page.getByLabel('Education *', { exact: true }).fill('B.Tech for this application');
  await page.getByLabel('Experience (optional)', { exact: true }).fill('Built a React recruitment portal.');
  await page.getByLabel('Cover note (optional)', { exact: true }).fill('I am interested in accessible frontend development.');
  const upload = page.getByLabel('Upload resume *', { exact: true });
  await upload.setInputFiles({ name: 'resume.txt', mimeType: 'text/plain', buffer: Buffer.from('unsupported') });
  await page.getByRole('alert').filter({ hasText: 'Choose a PDF or DOCX resume.' }).waitFor();
  await upload.setInputFiles({ name: 'resume.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
  await page.getByRole('alert').filter({ hasText: 'Resume must be 5 MB or smaller.' }).waitFor();
  await upload.setInputFiles({ name: 'resume.pdf', mimeType: 'application/pdf', buffer: Buffer.from('invalid PDF') });
  await click('Submit application');
  await page.getByRole('alert').filter({ hasText: 'not a valid PDF' }).waitFor();
  assert.equal(await page.getByLabel('Education *', { exact: true }).inputValue(), 'B.Tech for this application');
  const pdfPath = fileURLToPath(new URL('../../backend/tests/fixtures/resume.pdf', import.meta.url));
  await upload.setInputFiles(pdfPath);
  await page.waitForFunction(() => document.querySelector('[role="alert"]') === null);
  await page.screenshot({ path: output + '/application-form-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: output + '/application-form-mobile.png', fullPage: true });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Application form must fit a mobile screen');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await click('Submit application');
  await page.getByRole('status').filter({ hasText: 'Application submitted successfully.' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Already applied', exact: true }).isDisabled(), true);
  await page.getByRole('link', { name: 'My applications', exact: true }).click();
  await page.getByText('Applied', { exact: true }).waitFor();
  const ownDownloadPromise = page.waitForEvent('download');
  await click('Download resume');
  const ownDownload = await ownDownloadPromise;
  assert.equal(ownDownload.suggestedFilename(), 'resume.pdf');
  assert.deepEqual(readFileSync(await ownDownload.path()), readFileSync(pdfPath));
  await page.screenshot({ path: output + '/applicant-desktop.png', fullPage: true });
  await page.getByRole('link', { name: 'My profile', exact: true }).first().click();
  await page.getByLabel('Education', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Education', { exact: true }).inputValue(), 'B.Tech Computer Science', 'Application form must not edit the main profile');
  await page.getByLabel('Education', { exact: true }).fill('Profile changed after applying');
  await click('Save profile');
  await page.getByRole('status').filter({ hasText: 'Profile saved successfully.' }).waitFor();
  await page.goto('http://127.0.0.1:5174/provider/jobs');
  await heading('Welcome, Alex Applicant.');
  await logout();

  await page.getByLabel('Email address', { exact: true }).fill('provider@browser.test');
  await page.getByLabel('Password', { exact: true }).fill('BrowserTest123!');
  await click('Log in');
  await heading('Welcome, Taylor Provider.');
  await page.getByRole('link', { name: 'Applicants', exact: true }).click();
  await heading('Alex Applicant');
  await page.getByText('B.Tech for this application', { exact: false }).waitFor();
  assert.equal(await page.getByText('Profile changed after applying', { exact: true }).count(), 0);
  await page.getByText('Built a React recruitment portal.', { exact: true }).waitFor();
  await page.getByText('I am interested in accessible frontend development.', { exact: true }).waitFor();
  const providerDownloadPromise = page.waitForEvent('download');
  await click('Download resume');
  const providerDownload = await providerDownloadPromise;
  assert.deepEqual(readFileSync(await providerDownload.path()), readFileSync(pdfPath));
  await page.getByLabel('Application status', { exact: true }).selectOption('Shortlisted');
  await page.getByRole('status').filter({ hasText: 'Application status updated.' }).waitFor();
  await page.getByText('Shortlisted', { exact: true }).first().waitFor();
  await page.screenshot({ path: output + '/provider-desktop.png', fullPage: true });
  await page.getByRole('link', { name: 'Manage jobs', exact: true }).click();
  await click('Delete');
  await click('Confirm');
  await page.getByRole('status').filter({ hasText: 'closed to preserve application history' }).waitFor();
  await page.getByText('Closed', { exact: true }).waitFor();
  await logout();

  await page.getByLabel('Email address', { exact: true }).fill('applicant@browser.test');
  await page.getByLabel('Password', { exact: true }).fill('BrowserTest123!');
  await click('Log in');
  await heading('Welcome, Alex Applicant.');
  await page.getByRole('link', { name: 'My applications', exact: true }).click();
  await page.getByText('Shortlisted', { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: output + '/applicant-mobile.png', fullPage: true });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Mobile layout should not overflow horizontally');
  assert.deepEqual(errors, [], 'No browser runtime errors');
  console.log('Browser workflow passed: registration, both profiles, job post/edit, search, apply, duplicate prevention, role redirect, status update, history preservation, session restoration, and mobile layout.');
} catch (error) {
  if (page) await page.screenshot({ path: output + '/failure.png', fullPage: true }).catch(() => {});
  throw error;
} finally {
  if (browser) await browser.close();
  if (vite) { vite.kill(); await once(vite, 'exit').catch(() => {}); }
  if (backend.connected) { backend.send('stop'); await once(backend, 'exit'); }
}
