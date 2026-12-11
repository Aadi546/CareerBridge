import test from 'node:test';
import assert from 'node:assert/strict';
import { validateJob, availableFilter, escapeRegex, id } from '../utils/validation.js';

const valid = { title: ' React developer ', company: 'CareerBridge', description: 'Build applications.', type: 'Internship', location: 'Bengaluru', requiredSkills: ['React', 'JavaScript'], eligibility: 'Students', salaryOrStipend: '₹15,000 / month', deadline: '2099-12-31' };

test('job validation trims fields and sets inclusive UTC deadlines', () => {
  const job = validateJob(valid);
  assert.equal(job.title, 'React developer');
  assert.equal(job.status, 'Open');
  assert.equal(job.deadline.toISOString(), '2099-12-31T23:59:59.999Z');
});

test('job validation rejects ownership injection, invalid fields, types and dates', () => {
  for (const override of [{ providerId: 'other' }, { type: 'Contract' }, { deadline: '2099-02-30' }, { deadline: '2000-01-01' }, { requiredSkills: 'React' }, { requiredSkills: Array(31).fill('React') }, { title: '' }, { status: 'Removed' }]) {
    assert.throws(() => validateJob({ ...valid, ...override }), { status: 400 });
  }
  assert.equal(validateJob({ ...valid, status: 'Closed', deadline: '2000-01-01' }).status, 'Closed');
});

test('search combines filters and treats regex characters as literal text', () => {
  const filter = availableFilter({ search: 'React.*', type: 'Internship', location: 'Bengaluru' });
  assert.equal(filter.type, 'Internship');
  assert.equal(filter.status, 'Open');
  assert.equal(filter.$or[0].title.$regex, 'React\\.\\*');
  assert.equal(filter.location.$regex, 'Bengaluru');
  assert.ok(filter.deadline.$gte instanceof Date);
  assert.equal(new RegExp(escapeRegex('C++ (React)')).test('C++ (React)'), true);
  assert.throws(() => availableFilter({ search: { $ne: '' } }), { status: 400 });
  assert.throws(() => availableFilter({ type: 'Other' }), { status: 400 });
  assert.throws(() => id('bad-id'), { status: 400 });
});
