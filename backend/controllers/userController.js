import { getCollections } from '../config/db.js';
import { publicUser } from './authController.js';

const applicantDefaults = { phone: '', education: '', college: '', graduationYear: '', skills: [] };
const companyDefaults = { companyName: '', description: '', website: '', location: '' };

export function profileUser(user) {
  const key = user.role === 'applicant' ? 'applicantProfile' : 'companyProfile';
  const defaults = user.role === 'applicant' ? applicantDefaults : companyDefaults;
  const profile = Object.fromEntries(Object.keys(defaults).map(field => [field, user[key]?.[field] ?? defaults[field]]));
  return { ...publicUser(user), [key]: profile };
}

// Explicit allowlists prevent changes to role, email, password, IDs, or the other role's profile.
export function validateProfile(body, role) {
  function invalid(message) { const error = new Error(message); error.status = 400; throw error; }
  function object(value) { return value && typeof value === 'object' && !Array.isArray(value); }
  function text(value, label, max, required = false) {
    if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) {
      invalid(`${label} must be ${required ? 'nonempty text' : 'text'} of at most ${max} characters.`);
    }
    return value.trim();
  }
  if (!['applicant', 'provider'].includes(role)) { const error = new Error('Unsupported account role.'); error.status = 403; throw error; }
  const key = role === 'applicant' ? 'applicantProfile' : 'companyProfile';
  if (!object(body) || Object.keys(body).some(field => !['name', key].includes(field))) invalid('Only your name and your role-specific profile can be updated.');
  const name = text(body.name, 'Name', 100, true);
  const input = body[key];
  const defaults = role === 'applicant' ? applicantDefaults : companyDefaults;
  if (!object(input) || Object.keys(input).some(field => !Object.hasOwn(defaults, field))) invalid('Invalid profile fields.');
  let profile;
  if (role === 'applicant') {
    const phone = text(input.phone ?? '', 'Phone', 30);
    if (phone && !/^\+?[\d\s().-]{7,30}$/.test(phone)) invalid('Enter a valid phone number.');
    const graduationYear = text(input.graduationYear ?? '', 'Graduation year', 4);
    if (graduationYear && !/^(19|20|21)\d{2}$/.test(graduationYear)) invalid('Graduation year must be between 1900 and 2199.');
    const skills = input.skills ?? [];
    if (!Array.isArray(skills) || skills.length > 30) invalid('Skills must be an array of at most 30 items.');
    const normalizedSkills = skills.map(skill => text(skill, 'Each skill', 60, true));
    const seen = new Set();
    profile = {
      phone, education: text(input.education ?? '', 'Education', 150),
      college: text(input.college ?? '', 'College', 200), graduationYear,
      skills: normalizedSkills.filter(skill => { const key = skill.toLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; }),
    };
  } else {
    const website = text(input.website ?? '', 'Website', 500);
    if (website) {
      let url;
      try { url = new URL(website); } catch { invalid('Website must be a full http:// or https:// URL.'); }
      if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) invalid('Website must be an HTTP(S) URL without embedded credentials.');
    }
    profile = {
      companyName: text(input.companyName ?? '', 'Company name', 150),
      description: text(input.description ?? '', 'Description', 3000), website,
      location: text(input.location ?? '', 'Location', 150),
    };
  }
  return { name, [key]: profile };
}

export function getProfile(req, res) {
  res.json({ user: profileUser(req.user) });
}

export async function updateProfile(req, res) {
  let changes;
  try { changes = validateProfile(req.body, req.user.role); }
  catch (error) { if (error.status) return res.status(error.status).json({ message: error.message }); throw error; }
  const { users } = getCollections();
  const result = await users.updateOne({ _id: req.user._id }, { $set: changes });
  if (!result.matchedCount) return res.status(404).json({ message: 'Account no longer exists.' });
  const user = await users.findOne({ _id: req.user._id });
  if (!user) return res.status(404).json({ message: 'Account no longer exists.' });
  res.json({ message: 'Profile saved successfully.', user: profileUser(user) });
}
