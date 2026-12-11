import { getCollections, withTransaction } from '../config/db.js';
import { id, fail, applicationStatuses } from '../utils/validation.js';
import { parseApplication } from '../utils/applicationValidation.js';
import { validateResume, saveResume, removeResume, resumePath, publicApplication } from '../services/resumeStorage.js';

export async function apply(req, res) {
  const jobId = id(req.body.jobId);
  const applicantDetails = parseApplication(req.body);
  const resume = await validateResume(req.file);
  const { jobs, applications } = getCollections();
  let application;
  let fileSaved = false;
  try {
    await saveResume(resume, req.file.buffer);
    fileSaved = true;
    application = await withTransaction(async session => {
      const job = await jobs.findOne({ _id: jobId }, { session });
      if (!job) fail(404, 'Job not found.');
      if (job.status !== 'Open' || job.deadline < new Date()) fail(409, 'This job is closed or its deadline has passed.');
      if (await applications.findOne({ applicantId: req.user._id, jobId }, { session })) fail(409, 'You have already applied for this job.');
      const now = new Date();
      // Writing the job ensures a concurrent close/delete conflicts and retries safely.
      const changed = await jobs.updateOne({ _id: jobId, status: 'Open', deadline: { $gte: now } }, { $inc: { applicationCount: 1 } }, { session });
      if (!changed.matchedCount) fail(409, 'This job is no longer accepting applications.');
      const document = { applicantId: req.user._id, providerId: job.providerId, jobId, applicantDetails, resume, status: 'Applied', appliedAt: now, updatedAt: now };
      const result = await applications.insertOne(document, { session });
      return { ...document, _id: result.insertedId };
    });
  } catch (error) {
    // An uncertain commit may have succeeded: never remove a file referenced by a saved application.
    if (fileSaved) {
      const saved = await applications.findOne({ 'resume.storageName': resume.storageName }, { projection: { _id: 1 } });
      if (!saved) await removeResume(resume.storageName);
    }
    if (error.code === 11000) fail(409, 'You have already applied for this job.');
    throw error;
  }
  res.status(201).json({ message: 'Application submitted successfully.', application: publicApplication(application) });
}

const jobJoin = [
  { $lookup: { from: 'jobs', localField: 'jobId', foreignField: '_id', as: 'job' } },
  { $unwind: { path: '$job', preserveNullAndEmptyArrays: true } },
];

export async function myApplications(req, res) {
  const applications = await getCollections().applications.aggregate([
    { $match: { applicantId: req.user._id } }, { $sort: { appliedAt: -1 } }, ...jobJoin,
  ]).toArray();
  res.json({ applications: applications.map(publicApplication) });
}

export async function receivedApplications(req, res) {
  const match = { providerId: req.user._id };
  if (req.query.jobId !== undefined) {
    match.jobId = id(req.query.jobId);
    const job = await getCollections().jobs.findOne({ _id: match.jobId, providerId: req.user._id });
    if (!job) fail(404, 'Job not found or not owned by you.');
  }
  const applications = await getCollections().applications.aggregate([
    { $match: match }, { $sort: { appliedAt: -1 } }, ...jobJoin,
    { $match: { 'job.providerId': req.user._id } },
    { $lookup: { from: 'users', let: { applicantId: '$applicantId' }, pipeline: [
      { $match: { $expr: { $eq: ['$_id', '$$applicantId'] } } },
      { $project: { name: 1, email: 1, applicantProfile: 1 } },
    ], as: 'applicant' } },
    { $unwind: { path: '$applicant', preserveNullAndEmptyArrays: true } },
  ]).toArray();
  res.json({ applications: applications.map(publicApplication) });
}

export async function updateStatus(req, res) {
  const _id = id(req.params.id);
  if (!req.body || Object.keys(req.body).some(key => key !== 'status') || !applicationStatuses.slice(1).includes(req.body.status)) fail(400, 'Choose Under Review, Shortlisted, Selected, or Rejected.');
  const { applications, jobs } = getCollections();
  const application = await applications.findOne({ _id, providerId: req.user._id });
  if (!application || !(await jobs.findOne({ _id: application.jobId, providerId: req.user._id }))) fail(404, 'Application not found or not owned by you.');
  await applications.updateOne({ _id, providerId: req.user._id }, { $set: { status: req.body.status, updatedAt: new Date() } });
  res.json({ message: 'Application status updated.', application: publicApplication(await applications.findOne({ _id })) });
}

export async function downloadResume(req, res, next) {
  const { applications, jobs } = getCollections();
  const application = await applications.findOne({ _id: id(req.params.id) });
  if (!application) fail(404, 'Resume not found.');
  const isApplicant = req.user.role === 'applicant' && application.applicantId.equals(req.user._id);
  const isProvider = req.user.role === 'provider' && application.providerId.equals(req.user._id) &&
    await jobs.findOne({ _id: application.jobId, providerId: req.user._id }, { projection: { _id: 1 } });
  if (!isApplicant && !isProvider) fail(404, 'Resume not found.');
  if (!application.resume) fail(404, 'No resume was provided for this application.');
  res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Type': application.resume.contentType });
  res.download(resumePath(application.resume.storageName), application.resume.originalName, error => {
    if (!error) return;
    if (res.headersSent) return next(error);
    if (error.code === 'ENOENT') return res.status(404).json({ message: 'Resume file is unavailable. Contact the provider or check local backups.' });
    next(error);
  });
}
