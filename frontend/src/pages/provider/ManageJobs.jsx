import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import useApiData, { errorMessage } from '../../hooks/useApiData';
import api from '../../services/api';
import Feedback from '../../components/Feedback';
import StatusBadge from '../../components/StatusBadge';

export default function ManageJobs() {
  const resource = useApiData('/jobs/my/jobs');
  const location = useLocation();
  const [message, setMessage] = useState(location.state?.message || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);
  const [confirmId, setConfirmId] = useState(null);
  async function mutate(job, action) {
    setBusy(job._id); setError(''); setMessage('');
    try {
      let response;
      if (action === 'delete') response = await api.delete(`/jobs/${job._id}`);
      else {
        const payload = Object.fromEntries(['title', 'company', 'description', 'type', 'location', 'requiredSkills', 'eligibility', 'salaryOrStipend'].map(key => [key, job[key]]));
        response = await api.put(`/jobs/${job._id}`, { ...payload, deadline: job.deadline.slice(0, 10), status: job.status === 'Open' ? 'Closed' : 'Open' });
      }
      setMessage(response.data.message); setConfirmId(null); resource.refresh();
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(null); }
  }
  return <main><div className="page-heading"><div><span className="eyebrow">YOUR OPPORTUNITIES</span><h1>Manage jobs</h1></div><Link className="button" to="/provider/jobs/new">+ Post a job</Link></div><p className="intro">Keep your listings current and connect with applicants.</p>
    {message && <p className="status connected" role="status">{message}</p>}{error && <p className="error" role="alert">{error}</p>}<Feedback {...resource} retry={resource.refresh} />
    {resource.data && (!resource.data.jobs.length ? <div className="empty-state"><h2>Your first hire starts here.</h2><p>Post a job or internship to start receiving applications.</p></div> : <div className="job-grid">{resource.data.jobs.map(job => <article key={job._id} className="job-card"><div className="card-heading"><div><p className="company-name">{job.company}</p><h2>{job.title}</h2></div><StatusBadge status={job.status} /></div><p className="muted">{job.type} · {job.location}</p><p>{job.applicantCount} applications · Deadline {new Date(job.deadline).toLocaleDateString()}</p>{new Date(job.deadline) < new Date() && <p className="muted">Deadline passed. Edit the date before reopening.</p>}
      <div className="job-actions"><Link to={`/provider/jobs/${job._id}/edit`}>Edit</Link><Link to={`/provider/applicants?jobId=${job._id}`}>View applicants</Link><button className="secondary" disabled={!!busy} onClick={() => mutate(job, 'toggle')}>{busy === job._id ? 'Saving…' : job.status === 'Open' ? 'Close listing' : 'Reopen listing'}</button><button className="danger" disabled={!!busy} onClick={() => setConfirmId(job._id)}>Delete</button></div>
      {confirmId === job._id && <div className="confirm-box" role="group" aria-label="Confirm deletion"><p>{job.applicantCount ? 'This listing has applications and will be closed to preserve history.' : 'Delete this listing? This cannot be undone.'}</p><button disabled={!!busy} onClick={() => mutate(job, 'delete')}>Confirm</button><button className="secondary" disabled={!!busy} onClick={() => setConfirmId(null)}>Cancel</button></div>}
    </article>)}</div>)}
  </main>;
}
