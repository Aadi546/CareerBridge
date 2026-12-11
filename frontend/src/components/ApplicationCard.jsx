import { Link } from 'react-router-dom';
import StatusBadge from './StatusBadge';
import ResumeDownload from './ResumeDownload';

export default function ApplicationCard({ application, provider = false, onStatusChange, busy }) {
  const applicant = application.applicant;
  const details = application.applicantDetails;
  const profile = details || applicant?.applicantProfile;
  const name = details?.name || applicant?.name;
  const email = details?.email || applicant?.email;
  return <article className="job-card application-card"><div className="card-heading"><div><span className="eyebrow">{application.job?.company || 'Job unavailable'}</span><h2>{provider ? name || 'Account unavailable' : application.job?.title || 'Job unavailable'}</h2></div><StatusBadge status={application.status} /></div>
    {provider ? <p className="muted">{application.job?.title}</p> : <p className="muted">{application.job?.location} · {application.job?.type}</p>}
    {(provider || details) && <details className="submitted-details" open={provider}>
      <summary>{details ? 'Submitted applicant details' : 'Current profile (not saved at submission)'}</summary>
      {!provider && <p><strong>{name}</strong></p>}{email && <p><a href={`mailto:${email}`}>{email}</a>{profile?.phone && <> · {profile.phone}</>}</p>}
      <p>{[profile?.education, profile?.college, profile?.graduationYear].filter(Boolean).join(' · ') || 'Education not provided'}</p>
      <div className="skills">{profile?.skills?.length ? profile.skills.map(skill => <span key={skill}>{skill}</span>) : <small>No skills provided</small>}</div>
      {details?.experience && <><h3>Experience</h3><p className="preserve-text">{details.experience}</p></>}
      {details?.coverNote && <><h3>Cover note</h3><p className="preserve-text">{details.coverNote}</p></>}
    </details>}
    {!details && !provider && <p className="muted">Applicant details were not saved with this older application.</p>}
    <ResumeDownload application={application} />
    <p className="muted">Applied {new Date(application.appliedAt).toLocaleDateString()} · Updated {new Date(application.updatedAt).toLocaleDateString()}</p>
    {provider ? <div className="form-field application-status"><label htmlFor={`status-${application._id}`}>Application status</label><select id={`status-${application._id}`} value={application.status} disabled={busy} onChange={event => onStatusChange(application._id, event.target.value)}><option disabled value="Applied">Applied</option>{['Under Review', 'Shortlisted', 'Selected', 'Rejected'].map(status => <option key={status}>{status}</option>)}</select>{busy && <small role="status">Saving status…</small>}</div> : application.job && <Link to={`/applicant/jobs/${application.jobId}`}>View opportunity ↗</Link>}
  </article>;
}
