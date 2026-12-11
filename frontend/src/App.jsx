import { useEffect, useState } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import api from './services/api';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import ApplicantDashboard from './pages/applicant/Dashboard';
import ProviderDashboard from './pages/provider/Dashboard';
import Profile from './pages/applicant/Profile';
import CompanyProfile from './pages/provider/CompanyProfile';
import BrowseJobs from './pages/applicant/BrowseJobs';
import JobDetails from './pages/applicant/JobDetails';
import MyApplications from './pages/applicant/MyApplications';
import PostJob from './pages/provider/PostJob';
import ManageJobs from './pages/provider/ManageJobs';
import ViewApplicants from './pages/provider/ViewApplicants';

function Setup() {
  const [status, setStatus] = useState('Checking connection…');
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api.get('/health', { signal: controller.signal }).then(({ data }) => {
      setStatus(data.message);
      setConnected(data.database === 'connected');
    }).catch((error) => {
      if (error.code !== 'ERR_CANCELED') setStatus('API unavailable. Start local MongoDB and the backend.');
    });
    return () => controller.abort();
  }, []);
  return <main>
    <span className="eyebrow">YOUR NEXT CHAPTER STARTS HERE</span>
    <h1>Connecting ambition<br />with opportunity.</h1>
    <p className="intro">CareerBridge brings applicants and job providers together for jobs and internships.</p>
    <section className="panel">
      <div><span className="eyebrow">FIND YOUR WAY FORWARD</span><h2>Two roles. A world of possibilities.</h2></div>
      <p>Create an applicant account or register as a job provider. Your next opportunity starts with a connection.</p>
      <p><Link className="button" to="/register">Join CareerBridge ↗</Link></p>
      <div className={`status ${connected ? 'connected' : ''}`} role="status"><span className="dot" />{status}</div>
    </section>
    <div className="footnote">React + Vite <span> / </span> Node + Express <span> / </span> Local MongoDB</div>
  </main>;
}

export default function App() {
  return <><Navbar />
    <Routes><Route path="/" element={<Setup />} /><Route path="/login" element={<Login />} /><Route path="/register" element={<Register />} />
      <Route element={<ProtectedRoute role="applicant" />}>
        <Route path="/applicant/dashboard" element={<ApplicantDashboard />} /><Route path="/applicant/profile" element={<Profile />} />
        <Route path="/applicant/jobs" element={<BrowseJobs />} /><Route path="/applicant/jobs/:id" element={<JobDetails />} /><Route path="/applicant/applications" element={<MyApplications />} />
      </Route>
      <Route element={<ProtectedRoute role="provider" />}>
        <Route path="/provider/dashboard" element={<ProviderDashboard />} /><Route path="/provider/profile" element={<CompanyProfile />} />
        <Route path="/provider/jobs" element={<ManageJobs />} /><Route path="/provider/jobs/new" element={<PostJob key="new" />} /><Route path="/provider/jobs/:id/edit" element={<PostJob key="edit" />} /><Route path="/provider/applicants" element={<ViewApplicants />} />
      </Route>
      <Route path="*" element={<main><h1>Page not found.</h1><Link to="/">Back to CareerBridge</Link></main>} /></Routes>
    <footer>CareerBridge <span>Built for your next move.</span></footer></>;
}
