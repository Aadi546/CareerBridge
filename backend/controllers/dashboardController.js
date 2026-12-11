import { getCollections } from '../config/db.js';
import { publicUser } from './authController.js';

export async function dashboard(req, res) {
  const { jobs, applications } = getCollections();
  let stats;
  if (req.user.role === 'applicant') {
    const own = { applicantId: req.user._id };
    const [total, review, shortlisted, selected] = await Promise.all([
      applications.countDocuments(own), applications.countDocuments({ ...own, status: 'Under Review' }),
      applications.countDocuments({ ...own, status: 'Shortlisted' }), applications.countDocuments({ ...own, status: 'Selected' }),
    ]);
    stats = { 'Total applications': total, 'Under review': review, Shortlisted: shortlisted, Selected: selected };
  } else {
    const own = { providerId: req.user._id };
    const [total, received, open, shortlisted] = await Promise.all([
      jobs.countDocuments(own), applications.countDocuments(own),
      jobs.countDocuments({ ...own, status: 'Open', deadline: { $gte: new Date() } }), applications.countDocuments({ ...own, status: 'Shortlisted' }),
    ]);
    stats = { 'Total jobs posted': total, 'Applications received': received, 'Open positions': open, 'Shortlisted applicants': shortlisted };
  }
  res.json({ user: publicUser(req.user), stats });
}
