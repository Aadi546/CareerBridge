import { fail, text } from './validation.js';

export function validateApplicantDetails(input) {
  const fields = ['name', 'email', 'phone', 'education', 'college', 'graduationYear', 'skills', 'experience', 'coverNote'];
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !fields.includes(key))) {
    fail(400, 'Provide valid applicant details.');
  }
  const name = text(input.name, 'Name', 100);
  const email = text(input.email, 'Email', 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid contact email.');
  const phone = text(input.phone, 'Phone', 30);
  if (!/^\+?[\d\s().-]{7,30}$/.test(phone) || (phone.match(/\d/g) || []).length < 7) fail(400, 'Enter a valid phone number.');
  const education = text(input.education, 'Education', 150);
  const college = text(input.college ?? '', 'College', 200, false);
  const graduationYear = text(input.graduationYear ?? '', 'Graduation year', 4, false);
  if (graduationYear && !/^(19|20|21)\d{2}$/.test(graduationYear)) fail(400, 'Graduation year must be between 1900 and 2199.');
  if (!Array.isArray(input.skills) || !input.skills.length || input.skills.length > 30) fail(400, 'Provide between 1 and 30 skills.');
  const skills = [...new Set(input.skills.map(skill => text(skill, 'Each skill', 60)))];
  return {
    name, email, phone, education, college, graduationYear, skills,
    experience: text(input.experience ?? '', 'Experience', 3000, false),
    coverNote: text(input.coverNote ?? '', 'Cover note', 3000, false),
  };
}

export function parseApplication(body) {
  if (!body || Object.keys(body).some(key => !['jobId', 'applicantDetails'].includes(key))) fail(400, 'Provide only the job ID, applicant details, and resume.');
  let details;
  try { details = JSON.parse(body.applicantDetails); }
  catch { fail(400, 'Provide valid applicant details.'); }
  return validateApplicantDetails(details);
}
