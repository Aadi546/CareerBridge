import { useEffect, useRef, useState } from 'react';
import api from '../services/api';
import useApiData, { errorMessage } from '../hooks/useApiData';
import Feedback from './Feedback';

const MAX_RESUME_SIZE = 5 * 1024 * 1024;

export default function ApplicationForm({ job, onCancel, onSubmitted }) {
  const profile = useApiData('/users/profile');
  const [values, setValues] = useState(null);
  const [resume, setResume] = useState(null);
  const [error, setError] = useState('');
  const [fileError, setFileError] = useState('');
  const [busy, setBusy] = useState(false);
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    if (!profile.data) return;
    const user = profile.data.user;
    const details = user.applicantProfile;
    setValues({
      name: user.name, email: user.email, phone: details.phone, education: details.education,
      college: details.college, graduationYear: details.graduationYear,
      skills: details.skills.join(', '), experience: '', coverNote: '',
    });
  }, [profile.data]);

  function change(event) { setValues(current => ({ ...current, [event.target.name]: event.target.value })); setError(''); }
  function selectResume(event) {
    const file = event.target.files[0];
    setResume(null); setFileError(''); setError('');
    if (!file) return;
    if (!/\.(pdf|docx)$/i.test(file.name)) { setFileError('Choose a PDF or DOCX resume.'); return; }
    if (file.size > MAX_RESUME_SIZE) { setFileError('Resume must be 5 MB or smaller.'); return; }
    if (!file.size) { setFileError('The resume file is empty. Choose a different file.'); return; }
    setResume(file);
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!resume) { setFileError('Choose a PDF or DOCX resume before submitting.'); return; }
    const skills = values.skills.split(',').map(skill => skill.trim()).filter(Boolean);
    if (!skills.length || skills.length > 30 || skills.some(skill => skill.length > 60)) {
      setError('Provide between 1 and 30 skills, with at most 60 characters each.'); return;
    }
    setBusy(true); setError('');
    const body = new FormData();
    body.append('jobId', job._id);
    body.append('applicantDetails', JSON.stringify({ ...values, skills }));
    body.append('resume', resume);
    try {
      const { data } = await api.post('/applications', body, { timeout: 60000 });
      onSubmitted(data.message);
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }
  function field(name, label, { required = false, maxLength = 150, multiline = false, ...attributes } = {}) {
    const props = { id: `apply-${name}`, name, value: values[name], onChange: change, required, maxLength, ...attributes };
    return <div className={`form-field ${multiline ? 'full-width' : ''}`}><label htmlFor={props.id}>{label}{required ? ' *' : ' (optional)'}</label>{multiline ? <textarea {...props} rows={4} /> : <input {...props} />}</div>;
  }
  return <section className="panel application-form" aria-labelledby="application-heading">
    <span className="eyebrow">YOUR NEXT STEP</span><h2 id="application-heading" ref={heading} tabIndex={-1}>Apply for {job.title}</h2>
    <p>Review your details and attach your resume. Changes here are saved only with this application.</p>
    <Feedback {...profile} retry={profile.refresh} />
    {values && !profile.loading && !profile.error && <form onSubmit={submit}>
      <fieldset disabled={busy}><legend>Your details</legend>
        {field('name', 'Full name', { required: true, maxLength: 100, autoComplete: 'name' })}
        {field('email', 'Contact email', { required: true, maxLength: 254, type: 'email', autoComplete: 'email' })}
        {field('phone', 'Phone number', { required: true, maxLength: 30, type: 'tel', autoComplete: 'tel' })}
        {field('education', 'Education', { required: true })}
        {field('college', 'College / university', { maxLength: 200 })}
        {field('graduationYear', 'Graduation year', { maxLength: 4, inputMode: 'numeric', pattern: '(19|20|21)[0-9]{2}' })}
        {field('skills', 'Skills', { required: true, maxLength: 1860, placeholder: 'React, JavaScript, MongoDB' })}
        {field('experience', 'Experience', { multiline: true, maxLength: 3000, placeholder: 'Share relevant work, internships, or projects. You can leave this blank.' })}
        {field('coverNote', 'Cover note', { multiline: true, maxLength: 3000, placeholder: 'Why are you interested in this opportunity?' })}
      </fieldset>
      <fieldset disabled={busy} className="resume-fieldset"><legend>Resume</legend><div className="form-field full-width">
        <label htmlFor="apply-resume">Upload resume *</label><input id="apply-resume" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required onChange={selectResume} aria-describedby="resume-hint" aria-invalid={!!fileError} />
        <small id="resume-hint">PDF or DOCX, maximum 5 MB. Only you and the provider for this job can download it.</small>
        {resume && <span className="selected-file">{resume.name} · {(resume.size / 1024).toFixed(1)} KB</span>}
        {fileError && <p className="error" role="alert">{fileError}</p>}
      </div></fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-actions"><button type="submit" disabled={busy || !resume}>{busy ? 'Submitting application…' : 'Submit application'}</button><button type="button" className="secondary" disabled={busy} onClick={onCancel}>Cancel application</button></div>
      <small>Your submitted details and resume will stay as submitted, even if you edit your profile later.</small>
    </form>}
    {(!values || profile.error) && <button type="button" className="secondary" onClick={onCancel}>Cancel application</button>}
  </section>;
}
