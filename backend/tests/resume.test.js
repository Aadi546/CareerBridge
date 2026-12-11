import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateApplicantDetails } from '../utils/applicationValidation.js';
import { validateResume, MAX_RESUME_SIZE, publicApplication, resumePath } from '../services/resumeStorage.js';

const details = { name: ' Ada ', email: 'ADA@example.com', phone: '+91 98765 43210', education: ' B.Tech ', skills: ['React'], experience: 'Built a project', coverNote: 'Interested in this role' };

test('submitted details require core fields and accept optional experience and cover note', () => {
  const saved = validateApplicantDetails(details);
  assert.equal(saved.name, 'Ada'); assert.equal(saved.email, 'ada@example.com');
  assert.equal(saved.experience, 'Built a project'); assert.equal(saved.coverNote, 'Interested in this role');
  assert.equal(saved.college, ''); assert.equal(saved.graduationYear, '');
  for (const input of [{ name: '' }, { email: 'bad' }, { phone: '-------' }, { education: '' }, { skills: [] }, { skills: Array(31).fill('React') }, { applicantId: 'other' }, { coverNote: 'x'.repeat(3001) }, { graduationYear: 'oops' }]) {
    assert.throws(() => validateApplicantDetails({ ...details, ...input }), { status: 400 });
  }
});

test('PDF and DOCX uploads are validated by content instead of client MIME alone', async () => {
  for (const extension of ['pdf', 'docx']) {
    const buffer = await readFile(new URL(`./fixtures/resume.${extension}`, import.meta.url));
    const result = await validateResume({ buffer, originalname: `resume.${extension}`, mimetype: 'application/octet-stream' });
    assert.equal(result.size, buffer.length); assert.equal(result.originalName, `resume.${extension}`);
    assert.ok(result.storageName.endsWith(`.${extension}`));
    await assert.rejects(validateResume({ buffer: Buffer.from('not a resume'), originalname: `resume.${extension}` }), { status: 400 });
  }
});

test('missing, oversized, unsupported and mismatched uploads are rejected', async () => {
  await assert.rejects(validateResume(), { status: 400 });
  await assert.rejects(validateResume({ buffer: Buffer.alloc(MAX_RESUME_SIZE + 1), originalname: 'resume.pdf' }), { status: 413 });
  await assert.rejects(validateResume({ buffer: Buffer.from('text'), originalname: 'resume.exe' }), { status: 400 });
  const docx = await readFile(new URL('./fixtures/resume.docx', import.meta.url));
  await assert.rejects(validateResume({ buffer: docx, originalname: 'resume.pdf' }), { status: 400 });
  assert.throws(() => resumePath('../../secret.pdf'), { status: 404 });
});

test('public submissions hide server filenames and current profile when a snapshot exists', () => {
  const result = publicApplication({ applicantDetails: details, applicant: { name: 'Changed later' }, resume: { originalName: 'resume.pdf', storageName: 'secret.pdf', size: 100 } });
  assert.equal(result.resume.storageName, undefined); assert.equal(result.applicant, undefined);
  assert.equal(result.applicantDetails.name, ' Ada ');
  const legacy = publicApplication({ applicant: { name: 'Legacy profile' } });
  assert.equal(legacy.applicant.name, 'Legacy profile');
});
