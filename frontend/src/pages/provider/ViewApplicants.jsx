import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import useApiData, { errorMessage } from '../../hooks/useApiData';
import api from '../../services/api';
import ApplicationCard from '../../components/ApplicationCard';
import Feedback from '../../components/Feedback';

export default function ViewApplicants() {
  const [params, setParams] = useSearchParams();
  const jobId = params.get('jobId') || '';
  const jobs = useApiData('/jobs/my/jobs');
  const resource = useApiData(`/applications/received${jobId ? `?jobId=${encodeURIComponent(jobId)}` : ''}`);
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function changeStatus(id, status) {
    setBusy(id); setMessage(''); setError('');
    try { const { data } = await api.put(`/applications/${id}/status`, { status }); setMessage(data.message); resource.refresh(); }
    catch (error) { setError(errorMessage(error)); }
    finally { setBusy(null); }
  }
  return <main><span className="eyebrow">MEET YOUR NEXT TEAM MEMBER</span><h1>Applicants</h1><p className="intro">Review profiles and keep applicants updated at every step.</p>
    <Feedback loading={jobs.loading} error={jobs.error} retry={jobs.refresh} />
    {jobs.data && <label className="job-filter">Filter by listing<select value={jobId} onChange={event => { setParams(event.target.value ? { jobId: event.target.value } : {}); setMessage(''); setError(''); }}><option value="">All listings</option>{jobs.data.jobs.map(job => <option key={job._id} value={job._id}>{job.title} — {job.company}</option>)}</select></label>}
    {message && <p className="status connected" role="status">{message}</p>}{error && <p className="error" role="alert">{error}</p>}<Feedback {...resource} retry={resource.refresh} />
    {resource.data && (resource.data.applications.length ? <div className="job-grid">{resource.data.applications.map(application => <ApplicationCard key={application._id} application={application} provider onStatusChange={changeStatus} busy={!!busy} />)}</div> : <div className="empty-state"><h2>No applications yet</h2><p>Applications for your listings will appear here.</p></div>)}
  </main>;
}
