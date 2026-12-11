import { ObjectId } from 'mongodb';

export function fail(status, message) { const error = new Error(message); error.status = status; throw error; }
export function id(value) {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) fail(400, 'Invalid document ID.');
  return new ObjectId(value);
}
export function text(value, label, max = 200, required = true) {
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) fail(400, `${label} must be ${required ? 'nonempty ' : ''}text of at most ${max} characters.`);
  return value.trim();
}
export function queryText(value, label) {
  return value === undefined ? '' : text(value, label, 150, false);
}
export function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
export const jobTypes = ['Internship', 'Full-time', 'Part-time'];
export const applicationStatuses = ['Applied', 'Under Review', 'Shortlisted', 'Selected', 'Rejected'];

export function validateJob(body) {
  const fields = ['title', 'company', 'description', 'type', 'location', 'requiredSkills', 'eligibility', 'salaryOrStipend', 'deadline', 'status'];
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !fields.includes(key))) fail(400, 'Invalid job fields.');
  if (!jobTypes.includes(body.type)) fail(400, 'Choose Internship, Full-time, or Part-time.');
  if (!['Open', 'Closed'].includes(body.status ?? 'Open')) fail(400, 'Job status must be Open or Closed.');
  if (!Array.isArray(body.requiredSkills) || body.requiredSkills.length > 30) fail(400, 'Provide at most 30 required skills.');
  const skills = body.requiredSkills.map(skill => text(skill, 'Each skill', 60));
  const date = text(body.deadline, 'Deadline', 10);
  const start = new Date(`${date}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(start.getTime()) || start.toISOString().slice(0, 10) !== date) fail(400, 'Provide a valid deadline date.');
  // A deadline includes the entire calendar day in UTC.
  const deadline = new Date(`${date}T23:59:59.999Z`);
  if ((body.status ?? 'Open') === 'Open' && deadline < new Date()) fail(400, 'An open job must have a current or future deadline.');
  return {
    title: text(body.title, 'Title', 150), company: text(body.company, 'Company', 150),
    description: text(body.description, 'Description', 8000), type: body.type,
    location: text(body.location, 'Location', 150), requiredSkills: [...new Set(skills)],
    eligibility: text(body.eligibility, 'Eligibility', 2000), salaryOrStipend: text(body.salaryOrStipend, 'Salary or stipend', 150),
    deadline, status: body.status ?? 'Open',
  };
}

export function availableFilter(query = {}, now = new Date()) {
  const search = queryText(query.search, 'Search');
  const location = queryText(query.location, 'Location');
  const type = queryText(query.type, 'Type');
  if (type && !jobTypes.includes(type)) fail(400, 'Invalid employment type.');
  const filter = { status: 'Open', deadline: { $gte: now } };
  if (search) filter.$or = ['title', 'company'].map(field => ({ [field]: { $regex: escapeRegex(search), $options: 'i' } }));
  if (location) filter.location = { $regex: escapeRegex(location), $options: 'i' };
  if (type) filter.type = type;
  return filter;
}
