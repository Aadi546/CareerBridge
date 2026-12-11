import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function AuthForm({ register = false }) {
  const { user, loading, authenticate, sessionError } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState({ name: '', email: '', password: '', role: 'applicant' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const change = event => setValues({ ...values, [event.target.name]: event.target.value });
  async function submit(event) {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const account = await authenticate(register ? 'register' : 'login', values);
      navigate(`/${account.role}/dashboard`, { replace: true, state: { message: register ? 'Account created successfully. Welcome to CareerBridge!' : 'You are now logged in.' } });
    } catch (error) { setError(error.response?.data?.message || 'Unable to connect. Check the backend and try again.'); }
    finally { setBusy(false); }
  }
  if (loading) return <main role="status">Restoring your session…</main>;
  if (user) return <Navigate to={`/${user.role}/dashboard`} replace />;
  return <main className="auth-layout"><div><span className="eyebrow">{register ? 'MAKE YOUR NEXT MOVE' : 'WELCOME BACK'}</span><h1>{register ? 'Opportunity\nstarts here.' : 'Your next chapter\nawaits.'}</h1><p className="intro">One platform for applicants and job providers. Connect through jobs and internships.</p></div>
    <section className="panel auth-panel"><h2>{register ? 'Create your account' : 'Log in to CareerBridge'}</h2><p>{register ? 'Choose your role and get started.' : 'Enter your email and password to continue.'}</p>
      <form onSubmit={submit}>
        {register && <label>Full name<input name="name" value={values.name} onChange={change} autoComplete="name" required maxLength={100} /></label>}
        <label>Email address<input name="email" type="email" value={values.email} onChange={change} autoComplete="email" required maxLength={254} /></label>
        <div className="form-field"><label htmlFor="auth-password">Password</label><input id="auth-password" name="password" type="password" value={values.password} onChange={change} autoComplete={register ? 'new-password' : 'current-password'} required minLength={register ? 8 : undefined} aria-describedby={register ? 'password-hint' : undefined} />{register && <small id="password-hint">At least 8 characters, maximum 72 UTF-8 bytes.</small>}</div>
        {register && <label>I am a<select name="role" value={values.role} onChange={change}><option value="applicant">Applicant</option><option value="provider">Job Provider</option></select></label>}
        {(error || (!register && sessionError)) && <p className="error" role="alert">{error || sessionError}</p>}
        <button disabled={busy} type="submit">{busy ? 'Please wait…' : register ? 'Create account' : 'Log in'}</button>
      </form>
      <p className="auth-switch">{register ? 'Already have an account?' : 'New to CareerBridge?'} <Link to={register ? '/login' : '/register'}>{register ? 'Log in' : 'Create an account'}</Link></p>
    </section></main>;
}
