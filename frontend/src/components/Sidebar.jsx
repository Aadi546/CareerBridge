import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Sidebar() {
  const { user } = useAuth();
  const provider = user.role === 'provider';
  const links = provider ? [
    ['/provider/dashboard', 'Overview'], ['/provider/jobs', 'Manage jobs'], ['/provider/jobs/new', 'Post a job'],
    ['/provider/applicants', 'Applicants'], ['/provider/profile', 'Company profile'],
  ] : [
    ['/applicant/dashboard', 'Overview'], ['/applicant/jobs', 'Browse opportunities'],
    ['/applicant/applications', 'My applications'], ['/applicant/profile', 'My profile'],
  ];
  return <aside className="sidebar"><span className="eyebrow">{provider ? 'EMPLOYER WORKSPACE' : 'YOUR CAREER SPACE'}</span><nav aria-label="Workspace navigation">{links.map(([to, label]) => <NavLink end key={to} to={to}>{label}</NavLink>)}</nav><div className="sidebar-account"><strong>{user.name}</strong><span>{provider ? 'Job Provider' : 'Applicant'}</span></div></aside>;
}
