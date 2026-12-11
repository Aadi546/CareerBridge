import { Link, useLocation } from 'react-router-dom';
import useApiData from '../hooks/useApiData';
import Feedback from './Feedback';

export default function AccountDashboard({ role }) {
  const resource = useApiData(`/${role}/dashboard`);
  const location = useLocation();
  const provider = role === 'provider';
  const links = provider ? [['/provider/jobs/new', 'Post an opportunity', 'Find the next member of your team.'], ['/provider/applicants', 'Review applicants', 'Meet the people behind your applications.']] : [['/applicant/jobs', 'Explore opportunities', 'Discover open jobs and internships.'], ['/applicant/applications', 'Track your applications', 'See where your next chapter stands.']];
  return <main><span className="eyebrow">{provider ? 'JOB PROVIDER' : 'APPLICANT'} DASHBOARD</span><h1>{resource.data ? `Welcome, ${resource.data.user.name}.` : 'Your dashboard'}</h1><p className="intro">{provider ? 'Great teams start with the right connection.' : 'Every application is a step toward your next chapter.'}</p>
    {location.state?.message && <p className="status connected" role="status">{location.state.message}</p>}
    <Feedback {...resource} retry={resource.refresh} />
    {resource.data && <><div className="stats-grid">{Object.entries(resource.data.stats).map(([label, value]) => <article className="stat-card" key={label}><span>{label}</span><strong>{value}</strong></article>)}</div>
      <div className="quick-links">{links.map(([to, title, description]) => <Link className="quick-link" key={to} to={to}><span className="arrow">↗</span><h2>{title}</h2><p>{description}</p></Link>)}</div>
      <section className="panel"><h2>{provider ? 'Put your company in the spotlight.' : 'Tell your professional story.'}</h2><p>{provider ? 'Keep your company information current for prospective applicants.' : 'Keep your education, contact details, and skills up to date for employers.'}</p><Link to={`/${role}/profile`}>{provider ? 'Edit company profile' : 'Edit my profile'} ↗</Link></section>
    </>}
  </main>;
}
