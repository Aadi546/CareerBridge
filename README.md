# CareerBridge

A functional MERN job and internship recruitment platform with separate applicant and job provider workspaces. Built with React, Vite, React Router, Axios, Express, MongoDB's official Node.js driver, bcryptjs, and JWT. All seven development stages are implemented. Production data is retrieved from and persisted to MongoDB; there is no mock-data mode.

## Quick start (PowerShell)

Prerequisite: Node.js 22.19+ and locally installed MongoDB Community Server. CareerBridge uses a persistent local single-node replica set; no cloud database or internet connection is needed to run the installed app.

```powershell
cd backend
npm ci
# Only copy this template if .env does not already exist:
Copy-Item .env.example .env
```

Edit `backend/.env`:

```dotenv
PORT=5000
FRONTEND_URL=http://localhost:5173
MONGODB_URI=mongodb://127.0.0.1:27018/CareerBridge?replicaSet=careerbridge-local
MONGODB_DB=CareerBridge
JWT_SECRET=REPLACE_WITH_A_RANDOM_SECRET_OF_AT_LEAST_32_CHARACTERS
```

Both the supplied local `.env` and `.env.example` use this local URI. Keep `.env` private; it is ignored by Git. The existing local file already has a generated JWT secret. For a fresh setup, generate one using:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
npm run db:start
npm run dev
```

`npm run db:start` finds the installed mongod executable (preferring the 8.0 LTS branch), starts it in the background with a hidden window, and initializes the `careerbridge-local` replica set. It listens only on `127.0.0.1:27018`, separate from any existing database on port 27017. On another machine, install MongoDB Community Server first; if detection fails, set the MONGOD_PATH environment variable to the mongod executable.

Data and logs live in `backend/.data/mongodb` and are ignored by Git. Data survives app, database, and computer restarts. Run `npm run db:start` after restarting your computer; it reuses the same files and is safe to run when already started. Run `npm run db:stop` from backend to stop only this project's database without removing its files. Do not delete `.data` if you want to retain your data. This loopback-only local development instance does not require database credentials.

The replica set enables the application's transaction guarantees; a standalone MongoDB instance is not sufficient. Express starts only after MongoDB connects and indexes are ready. To inspect collections in MongoDB Compass or mongosh, connect with `mongodb://127.0.0.1:27018/CareerBridge?replicaSet=careerbridge-local` and open CareerBridge.

In a second terminal:

```powershell
cd frontend
npm ci
# Only if .env does not already exist:
Copy-Item .env.example .env
npm run dev
```

Open **http://localhost:5173**. `frontend/.env` defaults to `VITE_API_URL=http://localhost:5000/api`. Restart Vite after changing it. Verify backend connectivity with `Invoke-RestMethod http://localhost:5000/api/health`. Stop servers with Ctrl+C.

For a frontend production build: `npm run build` in frontend; `npm run preview` previews the output. If preview runs on another origin, update `FRONTEND_URL` accordingly. Serve frontend deep links with an index.html fallback when deploying. Deployment is not configured by this project.

## Folder structure

```text
backend/
  config/db.js                    Shared MongoClient, indexes, transactions
  controllers/
    authController.js             Registration, login, current identity
    userController.js             Applicant/company profile GET and PUT
    jobController.js              Search and job CRUD
    applicationController.js      Apply, own/received applications, status updates
    dashboardController.js        Counts from MongoDB
  middleware/
    authMiddleware.js             JWT verification and current user lookup
    roleMiddleware.js             Role authorization
  routes/                         Separate auth, users, jobs, applications routers
  utils/validation.js             IDs, allowlists, job validation, safe search
  tests/                          Fast validation and access-control tests
  integration/
    recruitment.test.js           Real MongoDB API workflow and concurrency tests
    ui-server.js                  Isolated backend used only by browser tests
  scripts/check.js                Syntax verification
  scripts/localMongo.js           Persistent local database start/stop
  scripts/verifyLocal.js          Local transaction and restart persistence check
  app.js                          Express middleware and route composition
  server.js                       Environment, DB startup, graceful shutdown
  .env.example
frontend/
  src/
    components/                   Navbar, Sidebar, JobCard, SearchBar,
                                  ApplicationCard, StatusBadge, ProtectedRoute,
                                  profile form, dashboard, feedback
    context/AuthContext.jsx       Authentication state and session restoration
    hooks/useApiData.js            Axios data fetching with cancellation and retry
    pages/auth/                   Login and single-page role-based registration
    pages/applicant/              Dashboard, Profile, BrowseJobs, JobDetails,
                                  MyApplications
    pages/provider/               Dashboard, CompanyProfile, PostJob (also edit),
                                  ManageJobs, ViewApplicants
    services/api.js                Shared Axios client and Bearer token attachment
    App.jsx                       React Router routes
    main.jsx                      BrowserRouter and AuthProvider
    styles.css                    Responsive styling
  tests/e2e.mjs                    Chrome workflow and mobile layout verification
  .env.example
```

## Stage 1 — Setup and database

`config/db.js` creates one shared MongoClient, pings the database, and exposes `users`, `jobs`, and `applications` through `db.collection()`. Controllers reuse this connection. Unique indexes enforce normalized user email and `{ applicantId, jobId }`. Additional indexes support listing ownership and application lookups. `server.js` loads dotenv, connects before accepting requests, and closes the connection on shutdown. `app.js` composes JSON middleware, CORS, routes, and consistent JSON errors.

Backend runtime dependencies: express, mongodb, cors, dotenv, bcryptjs, jsonwebtoken, multer, yauzl. Multer parses bounded multipart uploads; yauzl checks DOCX archive structure without extracting uploaded paths. Frontend runtime dependencies: react, react-dom, react-router-dom, axios. Vite/plugin-react provide builds. mongodb-memory-server-core and Playwright are development-only testing dependencies. No Mongoose, third-party authentication, external APIs, email, or notifications are used.

## Stage 2 — Authentication and authorization

`authController.js` validates registration, trims and lowercases email, hashes passwords with bcryptjs (12 rounds), and signs one-day JWTs. Passwords require at least 8 characters and at most 72 UTF-8 bytes. Responses expose only safe identity fields. Duplicate registration returns 409, including index conflicts from concurrent registration. Anyone can register as a provider without approval.

`authMiddleware.js` verifies signature, algorithm, expiry, and ObjectId, then reloads the user from MongoDB. `roleMiddleware.js` enforces applicant/provider permissions. The frontend's AuthContext uses useContext to share identity, role, authentication status, and logout. It restores sessions via `/auth/me`. ProtectedRoute waits for restoration and redirects guests or the wrong role. Tokens are stored in localStorage and removed on logout; already-issued JWTs remain valid until expiry. Changing JWT_SECRET invalidates existing tokens.

## Stage 3 — Profiles

`userController.js` uses `updateOne()` and `findOne()` with the authenticated account's ID. It permits name plus the current role's embedded profile only. Email, role, password, IDs, and the other profile cannot be modified through this API. Profile responses omit password hashes.

The shared ProfileForm demonstrates controlled useState inputs, useEffect loading, Axios PUT requests, validation errors, retries, disabled controls during save, and success feedback. Applicants edit phone, education, college, graduation year, and skills. Providers edit company name, description, HTTP(S) website, and location. Optional fields may be cleared. PUT replaces the role-specific profile, so omitted optional fields become empty.

## Stage 4 — Jobs and internships

`jobController.js` uses `insertOne()`, `find()`, `findOne()`, `updateOne()`, `deleteOne()`, and ObjectId. Providers create, edit, open/close, and manage their own listings. Provider IDs come from authentication. Public-in-platform job search combines title/company search, employment type, and location. Regex characters in search are escaped and treated as literal text.

BrowseJobs passes API data to reusable JobCards, and SearchBar manages filter inputs. JobDetails displays complete job information. PostJob handles both creation and editing, prepopulating company/location from the provider's stored profile. ManageJobs displays actual applicant counts, edit/applicant links, status controls, and explicit deletion confirmation.

Deadline dates include the full calendar day in UTC. Browse excludes closed/expired listings; direct links still display history. Reopening an expired listing requires editing its deadline. If a listing has applications, DELETE closes it and returns an explanatory message instead of deleting it.

## Stage 5 — Applications

**Apply now opens an application form.** It prefills saved profile details and requires name, contact email, phone, education, at least one skill, and a PDF or DOCX resume up to 5 MB (5 × 1024 × 1024 bytes). College, graduation year, experience, and cover note are optional. Applicants review/edit their details, attach a file, then choose **Submit application**. Cancelling creates no application. Form edits affect only that application, not the main profile.

The frontend sends multipart form data: `jobId`, `applicantDetails` (a JSON string containing the submitted fields), and `resume` (one file). applicantId comes exclusively from the JWT user. `applicationController.js` checks job availability and persists an immutable applicantDetails snapshot and resume metadata with status Applied. A unique compound index prevents duplicates. Transactions update the job and insert the application atomically; concurrent deletion/closure cannot leave an orphaned application. There is no redirect to an external application site.

`middleware/resumeUpload.js` parses the upload after authentication and role checks. `utils/applicationValidation.js` validates required/optional fields, and `services/resumeStorage.js` checks PDF signatures/end markers or DOCX ZIP/document entries, caps expanded DOCX content, and stores validated files with generated names in the ignored local folder `backend/.data/resumes`. Files from rejected or duplicate submissions are removed. If database commit confirmation is uncertain, a referenced file is preserved to avoid losing a successful submission. Resumes download as attachments.

`GET /api/applications/:id/resume` authorizes the submitting applicant or owning provider before downloading. The resume folder is never exposed through static hosting, server filenames are omitted from public API responses, and downloads disable caching. **Back up both MongoDB data and `backend/.data/resumes`** to preserve submissions. Test suites use separate temporary resume folders and never remove real application resumes.

MyApplications fetches only the logged-in applicant's records, joins job details with MongoDB aggregation, and displays title, company, dates, status, preserved applicant details, and resume download through ApplicationCard, ResumeDownload, and StatusBadge. Successful submission confirms the action and disables duplicate submission in the UI. MongoDB enforces the rule independently of the UI. Existing applications remain readable with “Resume not provided”; their current profile fallback is labeled clearly because historical submitted details were not saved.

## Stage 6 — Provider applicant management and dashboards

ViewApplicants loads all received applications or filters them by an owned listing. New applications display preserved details, experience, cover note, and a private resume download action. Later profile edits do not change these submissions. Legacy records can display an explicitly projected current applicant profile labeled as current information; passwords are excluded. Only the provider who owns the associated job can update statuses to Under Review, Shortlisted, Selected, or Rejected. Changes are saved with updatedAt and visible in the applicant's tracker after refresh/navigation.

Both dashboards calculate statistics with MongoDB `countDocuments()`. Applicants see total, under review, shortlisted, and selected applications. Providers see total jobs, applications received, current open positions (excluding expired listings), and shortlisted applicants. Application counts represent submitted applications, so the same person applying to two jobs counts twice. No sample statistics are hardcoded.

## API reference

All endpoints except register, login, and health require `Authorization: Bearer <token>`.

| Method | Endpoint | Access / purpose |
|---|---|---|
| GET | `/api/health` | Connection/startup health |
| POST | `/api/auth/register` | Register `{ name, email, password, role }` |
| POST | `/api/auth/login` | Login `{ email, password }` |
| GET | `/api/auth/me` | Current safe identity |
| GET / PUT | `/api/users/profile` | Own profile; PUT `{ name, applicantProfile }` or `{ name, companyProfile }` |
| GET | `/api/jobs` | Available listings; `search`, `type`, `location` query parameters |
| GET | `/api/jobs/:id` | Individual listing |
| POST | `/api/jobs` | Provider creates listing |
| PUT / DELETE | `/api/jobs/:id` | Owner updates / deletes or closes listing |
| GET | `/api/jobs/my/jobs` | Provider's listings with applicant counts |
| POST | `/api/applications` | Applicant submits multipart `jobId`, `applicantDetails` JSON, and one `resume` file |
| GET | `/api/applications/:id/resume` | Submitting applicant or job owner downloads the private resume |
| GET | `/api/applications/my` | Applicant's applications |
| GET | `/api/applications/received` | Provider's applications; optional `?jobId=...` |
| PUT | `/api/applications/:id/status` | Owner updates `{ status }` |
| GET | `/api/applicant/dashboard` | Applicant identity and statistics |
| GET | `/api/provider/dashboard` | Provider identity and statistics |

Job POST/PUT payload: `{ title, company, description, type, location, requiredSkills, eligibility, salaryOrStipend, deadline, status }`. requiredSkills is an array, deadline is `YYYY-MM-DD`, type is Internship / Full-time / Part-time, and status is Open / Closed. PUT sends all editable fields. The company is the provider-supplied display name for that listing; editing the company profile does not rewrite older listings.

Responses use 201 for creation, 400 for invalid input, 401 for invalid/missing sessions, 403 for wrong roles, 404 for missing or unowned records, and 409 for duplicate applications/registration or unavailable listings. Internal failures do not expose credentials.

## Stage 7 — Verification

```powershell
# In backend:
npm run check
npm test
npm run test:integration
# In frontend:
npm run build
npm run test:e2e
```

The integration command starts an actual temporary mongod replica set with real MongoDB storage/queries, not an in-memory JavaScript database or mocked collection. Its first run downloads MongoDB 7.0.24 to `backend/.cache/mongodb` (roughly 600 MB on Windows). This test database is separate from the persistent local CareerBridge database and deleted when tests stop. The app's normal server never uses it as a fallback.

Browser tests use installed Chrome or Edge on Windows, start isolated Express/Vite servers (frontend port 5174), and save screenshots under `frontend/test-results`. Set BROWSER_PATH to another Chromium executable if needed, or install Playwright Chromium with `npx playwright install chromium`. Test accounts/data are created through the API/UI only in the temporary test database.

Coverage includes registration/login and password hashing, profile persistence, role/owner authorization, job CRUD, combined filters, duplicate applications, own-only tracking, safe applicant details, all four provider status choices, database statistics, closed/expired restrictions, history-preserving deletion, concurrent duplicate/apply-delete races, and full frontend workflows with mobile overflow checks.

Verified results:

| Check | Result |
|---|---|
| All backend JavaScript syntax checks | Passed |
| Fast authentication/profile/job/resume tests | 15 passed |
| Real MongoDB workflow suite | 11 passed (parent suite plus 10 workflow checks), including uploads/downloads, snapshots, permissions, file cleanup, and the exact 5 MB boundary |
| Chrome end-to-end workflow | Passed; no browser runtime errors |
| Mobile viewport at 390px | Passed; no horizontal overflow; screenshot reviewed |
| Frontend production build | Passed |
| Persistent local MongoDB | Connected; transaction writes survived database restart |

Desktop applicant/provider screenshots and the mobile screenshot were visually reviewed. Browser testing also corrected accessible labels for password, profile hints, and application status controls.

For a local persistence check, run `npm run test:local` in backend. It uses an isolated random verification database, commits a transaction, restarts the project MongoDB instance, verifies the saved value survived, and removes only that verification database. Run it while the app is idle because it briefly restarts the local database. The CareerBridge application's data is preserved.

## Demonstration flow

1. Register as Job Provider. Complete Company profile.
2. Post an Internship with skills, eligibility, stipend, location, and a future deadline. Edit it and verify Manage jobs.
3. Log out, register as Applicant, and complete My profile.
4. Search by title/company, type, and location. Open the details and choose Apply now. Review applicant details, add optional experience/cover note, attach a PDF/DOCX resume up to 5 MB, and submit. Verify duplicate submission is blocked and My applications shows Applied with submitted details and a resume download.
5. Log back in as the provider. Open Applicants, review submitted education/skills/experience/cover note, download the resume, and set Under Review, Shortlisted, or Selected. Check dashboard counts.
6. Log back in as the applicant. Refresh My applications and verify the saved status and dashboard counts.
7. Close/reopen a listing. Try deleting one with applications: it closes and preserves history. Delete a listing without applications to demonstrate `deleteOne()`.
8. Inspect local collections/indexes in Compass or mongosh and explain the controller MongoDB operations, authentication/role middleware, React props/state/effects/context, and Router navigation.
