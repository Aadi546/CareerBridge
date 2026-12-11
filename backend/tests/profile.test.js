import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProfile, profileUser } from '../controllers/userController.js';

const applicant = { name: ' Ada ', applicantProfile: { phone: '+91 98765 43210', education: ' B.Tech ', college: ' University ', graduationYear: '2027', skills: [' React ', 'react', 'MongoDB'] } };
const company = { name: ' Provider ', companyProfile: { companyName: ' Bridge ', description: ' Careers ', website: 'https://example.com', location: ' Bengaluru ' } };

test('applicant profile normalizes fields, deduplicates skills, and supports clearing optional fields', () => {
  const result = validateProfile(applicant, 'applicant');
  assert.equal(result.name, 'Ada');
  assert.equal(result.applicantProfile.education, 'B.Tech');
  assert.deepEqual(result.applicantProfile.skills, ['React', 'MongoDB']);
  assert.deepEqual(validateProfile({ name: 'Ada', applicantProfile: {} }, 'applicant').applicantProfile, { phone: '', education: '', college: '', graduationYear: '', skills: [] });
});

test('profile input cannot change identity, role, password, or another role profile', () => {
  for (const changes of [{ role: 'provider' }, { email: 'other@example.com' }, { password: 'password' }, { _id: 'other' }, { companyProfile: {} }, { $set: { role: 'provider' } }]) {
    assert.throws(() => validateProfile({ ...applicant, ...changes }, 'applicant'), { status: 400 });
  }
  assert.throws(() => validateProfile({ ...company, applicantProfile: {} }, 'provider'), { status: 400 });
  assert.throws(() => validateProfile(applicant, 'admin'), { status: 403 });
});

test('applicant profile rejects malformed and oversized values', () => {
  for (const profile of [{ phone: 'not a phone' }, { graduationYear: '20xx' }, { skills: 'React' }, { skills: Array(31).fill('React') }, { skills: [''] }, { skills: ['a'.repeat(61)] }, { college: {} }, { education: 'a'.repeat(151) }, { unknown: true }]) {
    assert.throws(() => validateProfile({ name: 'Ada', applicantProfile: profile }, 'applicant'), { status: 400 });
  }
  for (const body of [null, [], {}, { name: '', applicantProfile: {} }, { name: 'Ada', applicantProfile: [] }]) {
    assert.throws(() => validateProfile(body, 'applicant'), { status: 400 });
  }
});

test('company profile accepts HTTP(S) and rejects unsafe or malformed websites', () => {
  assert.equal(validateProfile(company, 'provider').companyProfile.companyName, 'Bridge');
  for (const website of ['javascript:alert(1)', 'ftp://example.com', 'example.com', 'https://user:pass@example.com']) {
    assert.throws(() => validateProfile({ ...company, companyProfile: { website } }, 'provider'), { status: 400 });
  }
  assert.equal(validateProfile({ ...company, companyProfile: { website: '' } }, 'provider').companyProfile.website, '');
});

test('profile responses expose only the current role profile and safe identity fields', () => {
  const user = profileUser({ _id: '123', name: 'Ada', email: 'ada@example.com', role: 'applicant', password: 'hash', companyProfile: { description: 'private' }, applicantProfile: { skills: ['React'], hidden: 'private' } });
  assert.equal(user.password, undefined);
  assert.equal(user.companyProfile, undefined);
  assert.equal(user.applicantProfile.hidden, undefined);
  assert.equal(user.applicantProfile.phone, '');
  assert.deepEqual(user.applicantProfile.skills, ['React']);
});
