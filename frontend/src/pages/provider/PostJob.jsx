import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../../services/api';
import { errorMessage } from '../../hooks/useApiData';
import Feedback from '../../components/Feedback';

const empty = { title: '', company: '', description: '', type: 'Internship', location: '', requiredSkills: '', eligibility: '', salaryOrStipend: '', deadline: '', status: 'Open' };
export default function PostJob() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [values, setValues] = useState(empty);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setLoadError('');
    const request = id ? api.get('/jobs/my/jobs', { signal: controller.signal }) : api.get('/users/profile', { signal: controller.signal });
    request.then(({ data }) => {
      if (id) {
        const job = data.jobs.find(job => job._id === id);
        if (!job) throw new Error('Job not found or not owned by you.');
        setValues(Object.fromEntries(Object.keys(empty).map(key => [key, key === 'deadline' ? job.deadline.slice(0, 10) : key === 'requiredSkills' ? job.requiredSkills.join(', ') : job[key]])));
      } else setValues({ ...empty, company: data.user.companyProfile.companyName, location: data.user.companyProfile.location });
    }).catch(error => { if (!controller.signal.aborted) setLoadError(error.response?.data?.message || error.message || 'Unable to load job.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, version]);
  const change = event => setValues({ ...values, [event.target.name]: event.target.value });
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    const payload = { ...values, requiredSkills: values.requiredSkills.split(',').map(value => value.trim()).filter(Boolean) };
    try {
      const { data } = id ? await api.put(`/jobs/${id}`, payload) : await api.post('/jobs', payload);
      navigate('/provider/jobs', { state: { message: data.message } });
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }
  function field(name, label, maxLength, multiline = false, type = 'text') {
    return <label htmlFor={`job-${name}`}>{label}{multiline ? <textarea id={`job-${name}`} name={name} value={values[name]} onChange={change} maxLength={maxLength} required rows={5} /> : <input id={`job-${name}`} name={name} value={values[name]} onChange={change} maxLength={maxLength} type={type} required={name !== 'requiredSkills'} />}</label>;
  }
  return <main><Link className="back-link" to="/provider/jobs">← Manage jobs</Link><span className="eyebrow">BUILD YOUR NEXT GREAT TEAM</span><h1>{id ? 'Edit opportunity' : 'Post an opportunity'}</h1><p className="intro">Share the details applicants need to take their next step.</p><Feedback loading={loading} error={loadError} retry={() => setVersion(value => value + 1)} />
    {!loading && !loadError && <section className="panel profile-panel"><form onSubmit={submit}>{error && <p role="alert" className="error">{error}</p>}<fieldset disabled={busy}><legend>Opportunity details</legend>
      {field('title', 'Job title', 150)}{field('company', 'Company', 150)}
      <label>Employment type<select name="type" value={values.type} onChange={change}>{['Internship', 'Full-time', 'Part-time'].map(type => <option key={type}>{type}</option>)}</select></label>
      {field('location', 'Location', 150)}{field('salaryOrStipend', 'Salary / stipend', 150)}{field('deadline', 'Application deadline (end of day UTC)', undefined, false, 'date')}
      {field('description', 'Job description', 8000, true)}{field('eligibility', 'Eligibility criteria', 2000, true)}{field('requiredSkills', 'Required skills (comma separated, up to 30)', 1860)}
      <label>Listing status<select name="status" value={values.status} onChange={change}><option>Open</option><option>Closed</option></select></label>
    </fieldset><button type="submit" disabled={busy}>{busy ? 'Saving…' : id ? 'Save changes' : 'Post opportunity'}</button></form></section>}
  </main>;
}
