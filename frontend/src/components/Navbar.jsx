import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout, loading } = useAuth();
  const navigate = useNavigate();
  return <header><Link to="/" className="brand"><span className="brand-icon">↗</span>CareerBridge</Link>
    <nav aria-label="Main navigation">{!loading && (user ? <><Link to={`/${user.role}/dashboard`}>Dashboard</Link><Link to={`/${user.role}/profile`}>{user.role === 'provider' ? 'Company profile' : 'My profile'}</Link><button className="secondary" onClick={() => { logout(); navigate('/login'); }}>Log out</button></> : <><Link to="/login">Log in</Link><Link className="button" to="/register">Get started</Link></>)}</nav>
  </header>;
}
