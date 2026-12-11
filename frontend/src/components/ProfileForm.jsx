import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function ProfileForm({ role }) {
  const { updateIdentity } = useAuth();
  const [values, setValues] = useState(null);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [reload, setReload] = useState(0);
  const applicant = role === 'applicant';
  const key = applicant ? 'applicantProfile' : 'companyProfile';

  function populate(user) {
    setEmail(user.email);
    setValues({ name: user.name, ...user[key], ...(applicant ? { skills: user[key].skills.join(', ') } : {}) });
  }

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    api.get('/users/profile', { signal: controller.signal }).then(({ data }) => {
      if (data.user.role !== role) throw new Error('Unexpected profile role.');
      populate(data.user);
    }).catch(error => {
      if (error.code !== 'ERR_CANCELED') setError(error.response?.data?.message || 'Unable to load your profile. Please try again.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  // A role change remounts this page through its protected route.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, reload]);

  function change(event) {
    setValues(current => ({ ...current, [event.target.name]: event.target.value }));
    setMessage('');
  }

  async function submit(event) {
    event.preventDefault(); setSaving(true); setError(''); setMessage('');
    const { name, ...profile } = values;
    if (applicant) profile.skills = profile.skills.split(',').map(skill => skill.trim()).filter(Boolean);
    try {
      const { data } = await api.put('/users/profile', { name, [key]: profile });
      populate(data.user); updateIdentity(data.user); setMessage(data.message);
    } catch (error) { setError(error.response?.data?.message || 'Unable to save your profile. Please try again.'); }
    finally { setSaving(false); }
  }

  function field(name, label, options = {}) {
    const { hint, multiline, ...attributes } = options;
    const id = `profile-${name}`;
    const props = { id, name, value: values[name] ?? '', onChange: change, ...attributes, ...(hint ? { 'aria-describedby': `${id}-hint` } : {}) };
    return <div className="form-field"><label htmlFor={id}>{label}</label>{multiline ? <textarea {...props} rows={6} /> : <input {...props} />}{hint && <small id={`${id}-hint`}>{hint}</small>}</div>;
  }

  return <main className="profile-page"><Link className="back-link" to={`/${role}/dashboard`}>← Back to dashboard</Link><span className="eyebrow">{applicant ? 'YOUR PROFESSIONAL STORY' : 'INTRODUCE YOUR COMPANY'}</span><h1>{applicant ? 'My profile' : 'Company profile'}</h1><p className="intro">{applicant ? 'Keep your education, contact details, and skills up to date.' : 'Tell applicants about your company and where you work.'}</p>
    <section className="panel profile-panel">
      {loading ? <p role="status">Loading your profile…</p> : <>
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p className="status connected" role="status">{message}</p>}
        {!values ? <button onClick={() => setReload(value => value + 1)}>Try again</button> : <form onSubmit={submit}>
          <fieldset disabled={saving}><legend>Account information</legend>
            {field('name', 'Full name', { required: true, maxLength: 100, autoComplete: 'name' })}
            <label>Email address<input value={email} readOnly type="email" /><small>Your login email stays linked to this account.</small></label>
          </fieldset>
          <fieldset disabled={saving}><legend>{applicant ? 'Applicant details' : 'Company details'}</legend>
            {applicant ? <>
              {field('phone', 'Phone number', { type: 'tel', maxLength: 30, autoComplete: 'tel' })}
              {field('education', 'Education', { maxLength: 150, placeholder: 'e.g. B.Tech in Computer Science' })}
              {field('college', 'College / university', { maxLength: 200 })}
              {field('graduationYear', 'Graduation year', { inputMode: 'numeric', pattern: '(19|20|21)[0-9]{2}', maxLength: 4, placeholder: 'e.g. 2027' })}
              {field('skills', 'Skills', { maxLength: 1860, hint: 'Separate skills with commas. Up to 30 skills, 60 characters each.', placeholder: 'e.g. React, JavaScript, MongoDB' })}
            </> : <>
              {field('companyName', 'Company name', { maxLength: 150, autoComplete: 'organization' })}
              {field('description', 'Company description', { multiline: true, maxLength: 3000 })}
              {field('website', 'Website', { type: 'url', maxLength: 500, placeholder: 'https://example.com', hint: 'Use a full http:// or https:// address.' })}
              {field('location', 'Location', { maxLength: 150, placeholder: 'e.g. Bengaluru, India' })}
            </>}
          </fieldset>
          <div className="form-actions"><button disabled={saving} type="submit">{saving ? 'Saving…' : 'Save profile'}</button><small>Profile details are optional and can be cleared.</small></div>
        </form>}
      </>}
    </section></main>;
}
