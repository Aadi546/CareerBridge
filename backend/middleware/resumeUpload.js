import multer from 'multer';
import { MAX_RESUME_SIZE } from '../services/resumeStorage.js';

// Memory storage means malformed or unauthenticated submissions never leave temporary disk files.
const upload = multer({
  storage: multer.memoryStorage(),
  // Busboy emits its limit at the boundary; allow one extra byte, then validate the exact 5 MB cap.
  limits: { fileSize: MAX_RESUME_SIZE + 1, files: 1, fields: 2, parts: 3, fieldSize: 25000, fieldNameSize: 100 },
}).single('resume');

export function resumeUpload(req, res, next) {
  if (!req.is('multipart/form-data')) return res.status(400).json({ message: 'Submit applicant details and a resume using the application form.' });
  upload(req, res, error => {
    if (!error) return next();
    if (error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'Resume must be 5 MB or smaller.' });
    if (error instanceof multer.MulterError) return res.status(400).json({ message: 'Upload one resume and the required application details only.' });
    res.status(400).json({ message: 'The upload could not be read. Please select your resume and try again.' });
  });
}
