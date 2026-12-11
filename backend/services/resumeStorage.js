import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import yauzl from 'yauzl';
import { fail } from '../utils/validation.js';

export const MAX_RESUME_SIZE = 5 * 1024 * 1024;
const defaultDirectory = fileURLToPath(new URL('../.data/resumes/', import.meta.url));
export const resumeDirectory = () => resolve(process.env.RESUME_DIR || defaultDirectory);

async function validateDocx(buffer) {
  // Read entries in sequence and cap expanded data. Never extract uploaded paths to disk.
  await new Promise((resolvePromise, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true, validateEntrySizes: true, strictFileNames: true }, (error, zip) => {
      if (error) return reject(error);
      let settled = false;
      let expanded = 0;
      let count = 0;
      const seen = new Set();
      const xml = {};
      const required = ['[Content_Types].xml', '_rels/.rels', 'word/document.xml'];
      const finish = error => {
        if (settled) return;
        settled = true; zip.close();
        if (error) reject(error); else resolvePromise();
      };
      zip.on('error', finish);
      zip.on('entry', entry => {
        if (settled) return;
        expanded += entry.uncompressedSize;
        if (++count > 1000 || expanded > 30 * 1024 * 1024 || seen.has(entry.fileName) || entry.generalPurposeBitFlag & 1 || /vbaProject\.bin$/i.test(entry.fileName)) {
          return finish(new Error('Invalid DOCX archive.'));
        }
        seen.add(entry.fileName);
        if (entry.fileName.endsWith('/')) { zip.readEntry(); return; }
        zip.openReadStream(entry, (error, stream) => {
          if (error) return finish(error);
          let bytes = 0;
          const chunks = [];
          stream.on('error', finish);
          stream.on('data', chunk => {
            bytes += chunk.length;
            if (bytes > entry.uncompressedSize || (required.includes(entry.fileName) && bytes > 8 * 1024 * 1024)) {
              stream.destroy(new Error('Invalid DOCX entry size.')); return;
            }
            if (required.includes(entry.fileName)) chunks.push(chunk);
          });
          stream.on('end', () => {
            if (settled) return;
            if (required.includes(entry.fileName)) xml[entry.fileName] = Buffer.concat(chunks).toString('utf8');
            zip.readEntry();
          });
        });
      });
      zip.on('end', () => {
        const types = xml['[Content_Types].xml'] || '';
        const document = xml['word/document.xml'] || '';
        const relationships = xml['_rels/.rels'] || '';
        if (!required.every(name => xml[name]) || !types.includes('application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml') ||
            !document.includes('http://schemas.openxmlformats.org/wordprocessingml/2006/main') || !/<(?:\w+:)?document\b/.test(document) ||
            !relationships.includes('officeDocument') || /<!DOCTYPE|<!ENTITY/i.test(Object.values(xml).join(''))) {
          return finish(new Error('Not a DOCX document.'));
        }
        finish();
      });
      zip.readEntry();
    });
  });
}

export async function validateResume(file) {
  if (!file?.buffer?.length) fail(400, 'Upload a resume before submitting your application.');
  if (file.buffer.length > MAX_RESUME_SIZE) fail(413, 'Resume must be 5 MB or smaller.');
  const extension = extname(file.originalname).toLowerCase();
  let contentType;
  if (extension === '.pdf') {
    if (!/^%PDF-\d\.\d/.test(file.buffer.subarray(0, 16).toString('ascii')) || !file.buffer.subarray(-2048).includes(Buffer.from('%%EOF'))) {
      fail(400, 'The uploaded file is not a valid PDF.');
    }
    contentType = 'application/pdf';
  } else if (extension === '.docx') {
    try { await validateDocx(file.buffer); }
    catch { fail(400, 'The uploaded file is not a valid DOCX document.'); }
    contentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  } else fail(400, 'Upload a PDF or DOCX resume.');
  const originalName = basename(file.originalname.replaceAll('\\', '/')).replace(/[\x00-\x1f\x7f]/g, '').slice(0, 180) || `resume${extension}`;
  return { originalName, contentType, size: file.buffer.length, storageName: `${randomUUID()}${extension}` };
}

export function resumePath(storageName) {
  if (typeof storageName !== 'string' || !/^[a-f\d-]{36}\.(pdf|docx)$/.test(storageName)) fail(404, 'Resume not found.');
  return resolve(resumeDirectory(), storageName);
}

export async function saveResume(metadata, buffer) {
  await mkdir(resumeDirectory(), { recursive: true });
  try { await writeFile(resumePath(metadata.storageName), buffer, { flag: 'wx', mode: 0o600 }); }
  catch (error) {
    if (error.code !== 'EEXIST') await removeResume(metadata.storageName);
    throw error;
  }
}

export async function removeResume(storageName) {
  try { await unlink(resumePath(storageName)); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

export function publicApplication(application) {
  const result = { ...application };
  if (result.applicantDetails) delete result.applicant; // Only legacy submissions need the current profile lookup.
  if (result.resume) {
    const { storageName, ...resume } = result.resume;
    result.resume = resume;
  }
  return result;
}
