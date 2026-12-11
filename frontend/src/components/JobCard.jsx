import { Link } from 'react-router-dom';
import StatusBadge from './StatusBadge';

export default function JobCard({ job }) {
  return <article className="job-card"><div className="card-heading"><span className="company-mark" aria-hidden="true">{job.company.slice(0, 1).toUpperCase()}</span><div><p className="company-name">{job.company}</p><h2><Link to={`/applicant/jobs/${job._id}`}>{job.title}</Link></h2></div><StatusBadge status={job.type} /></div>
    <p className="muted">{job.location} · {job.salaryOrStipend}</p><p className="job-excerpt">{job.description}</p>
    <div className="skills">{job.requiredSkills.map(skill => <span key={skill}>{skill}</span>)}</div><div className="card-bottom"><small>Apply by {new Date(job.deadline).toLocaleDateString()}</small><Link to={`/applicant/jobs/${job._id}`}>View opportunity ↗</Link></div>
  </article>;
}
