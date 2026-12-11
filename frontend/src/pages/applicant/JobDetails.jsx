import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import useApiData from '../../hooks/useApiData';
import Feedback from '../../components/Feedback';
import StatusBadge from '../../components/StatusBadge';
import ApplicationForm from '../../components/ApplicationForm';

export default function JobDetails() {
  const { id } = useParams();
  const jobResource = useApiData(`/jobs/${id}`);
  const applicationResource = useApiData('/applications/my');
  const [formOpen, setFormOpen] = useState(false);
  const [message, setMessage] = useState('');
  const job = jobResource.data?.job;
  const applied = applicationResource.data?.applications.some(application => application.jobId === id) || !!message;
  const closed = job && (job.status !== 'Open' || new Date(job.deadline) < new Date());
  return <main><Link className="back-link" to="/applicant/jobs">← Browse opportunities</Link><Feedback {...jobResource} retry={jobResource.refresh} />
    {job && <><span className="eyebrow">{job.company}</span><h1>{job.title}</h1><div className="detail-meta"><StatusBadge status={job.type} /><StatusBadge status={closed ? 'Closed' : 'Open'} /><span>{job.location}</span><span>{job.salaryOrStipend}</span></div>
      <section className="panel detail-panel"><h2>About this opportunity</h2><p className="preserve-text">{job.description}</p><h2>Required skills</h2><div className="skills">{job.requiredSkills.map(skill => <span key={skill}>{skill}</span>)}</div><h2>Eligibility</h2><p className="preserve-text">{job.eligibility}</p><p>Application deadline: {new Date(job.deadline).toLocaleDateString()} (end of day UTC)</p>
        <Feedback loading={applicationResource.loading} error={applicationResource.error} retry={applicationResource.refresh} />
        {message && <p className="status connected" role="status">{message} <Link to="/applicant/applications">Track application</Link></p>}
        {!formOpen && <button onClick={() => setFormOpen(true)} disabled={applied || closed || applicationResource.loading || !!applicationResource.error}>{applied ? 'Already applied' : closed ? 'Applications closed' : 'Apply now'}</button>}
      </section>
      {formOpen && !applied && <ApplicationForm key={id} job={job} onCancel={() => setFormOpen(false)} onSubmitted={confirmation => { setMessage(confirmation); setFormOpen(false); applicationResource.refresh(); }} />}
    </>}
  </main>;
}
