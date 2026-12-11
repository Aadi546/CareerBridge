import { useState } from 'react';
import api from '../services/api';

export default function ResumeDownload({ application }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function download() {
    setBusy(true); setError('');
    try {
      const { data } = await api.get(`/applications/${application._id}/resume`, { responseType: 'blob', timeout: 60000 });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url; link.download = application.resume.originalName; document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      let message;
      try { message = JSON.parse(await error.response.data.text()).message; } catch { /* A connection error has no JSON body. */ }
      setError(message || 'Unable to download your resume. Please try again.');
    } finally { setBusy(false); }
  }
  if (!application.resume) return <p className="muted">Resume not provided for this application.</p>;
  return <div className="resume-download"><small>{application.resume.originalName} · {(application.resume.size / 1024).toFixed(1)} KB</small><button className="secondary" onClick={download} disabled={busy}>{busy ? 'Downloading…' : 'Download resume'}</button>{error && <p role="alert" className="error">{error}</p>}</div>;
}
