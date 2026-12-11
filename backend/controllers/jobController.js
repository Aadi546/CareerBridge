import { getCollections, withTransaction } from '../config/db.js';
import { id, fail, validateJob, availableFilter } from '../utils/validation.js';

export async function listJobs(req, res) {
  const jobs = await getCollections().jobs.find(availableFilter(req.query)).sort({ createdAt: -1 }).toArray();
  res.json({ jobs });
}

export async function getJob(req, res) {
  const job = await getCollections().jobs.findOne({ _id: id(req.params.id) });
  if (!job) fail(404, 'Job not found.');
  res.json({ job });
}

export async function createJob(req, res) {
  const job = { ...validateJob(req.body), providerId: req.user._id, createdAt: new Date(), applicationCount: 0 };
  const result = await getCollections().jobs.insertOne(job);
  res.status(201).json({ message: 'Job posted successfully.', job: { ...job, _id: result.insertedId } });
}

export async function updateJob(req, res) {
  const _id = id(req.params.id);
  const changes = validateJob(req.body);
  const { jobs } = getCollections();
  const result = await jobs.updateOne({ _id, providerId: req.user._id }, { $set: { ...changes, updatedAt: new Date() } });
  if (!result.matchedCount) fail(404, 'Job not found or not owned by you.');
  res.json({ message: 'Job updated successfully.', job: await jobs.findOne({ _id }) });
}

export async function myJobs(req, res) {
  const jobs = await getCollections().jobs.aggregate([
    { $match: { providerId: req.user._id } }, { $sort: { createdAt: -1 } },
    { $lookup: { from: 'applications', localField: '_id', foreignField: 'jobId', as: 'applications' } },
    { $set: { applicantCount: { $size: '$applications' } } }, { $unset: 'applications' },
  ]).toArray();
  res.json({ jobs });
}

export async function deleteJob(req, res) {
  const _id = id(req.params.id);
  const { jobs, applications } = getCollections();
  const outcome = await withTransaction(async session => {
    const job = await jobs.findOne({ _id, providerId: req.user._id }, { session });
    if (!job) fail(404, 'Job not found or not owned by you.');
    const hasApplications = await applications.findOne({ jobId: _id }, { session, projection: { _id: 1 } });
    if (hasApplications) {
      await jobs.updateOne({ _id }, { $set: { status: 'Closed', updatedAt: new Date() } }, { session });
      return { closed: true, message: 'This job has applications, so it was closed to preserve application history.' };
    }
    await jobs.deleteOne({ _id, providerId: req.user._id }, { session });
    return { closed: false, message: 'Job deleted successfully.' };
  });
  res.json(outcome);
}
