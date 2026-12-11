import useApiData from '../../hooks/useApiData';
import Feedback from '../../components/Feedback';
import ApplicationCard from '../../components/ApplicationCard';
import { Link } from 'react-router-dom';

export default function MyApplications() {
  const resource = useApiData('/applications/my');
  return <main><span className="eyebrow">EVERY STEP FORWARD</span><h1>My applications</h1><p className="intro">Follow the progress of every opportunity you have applied for.</p><Feedback {...resource} retry={resource.refresh} />
    {resource.data && <>{resource.data.applications.length ? <div className="job-grid">{resource.data.applications.map(application => <ApplicationCard key={application._id} application={application} />)}</div> : <div className="empty-state"><h2>Your next move is waiting.</h2><p>You haven’t submitted any applications yet.</p><Link className="button" to="/applicant/jobs">Browse opportunities</Link></div>}<button className="secondary refresh-button" onClick={resource.refresh}>Refresh statuses</button></>}
  </main>;
}
