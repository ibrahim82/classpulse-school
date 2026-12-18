# ClassPulse School — نبض الصف

**One platform for the whole school day.** ClassPulse School replaces the separate
tools a school subscribes to today — the LMS, the live-quiz app, the polling
app, the exit-ticket form — with a single interactive, bilingual
(Arabic / English) platform, and adds the layer none of them have: an agent
that finds the **misconception behind a student's mistake**, groups students by
that misconception, prepares a remedial activity and a parent message for the
teacher to approve, and follows up week by week until the error disappears.

> **Demo-data note:** every student, score, class and number in this repository
> is fictional sample data, labelled "demo data" wherever it appears in the
> app. Nothing here claims measured learning gains, detection accuracy, or
> pilot results. Pricing shown in the app is illustrative.

## Why ClassPulse

Most classroom tools answer one question: *"Is the answer correct?"*
ClassPulse answers the next one: *"Why did the student make this mistake, and
what happens next so it does not recur?"*

The core loop:

1. **Teacher creates an activity** inside ClassPulse (starter, check, or exit ticket).
2. **Students respond** live in class or submit work (typed, photo, or PDF).
3. **The agent checks the work** against the teacher's rubric and names the
   misconception behind each error.
4. **Students are grouped by misconception**, each group gets a remedial
   activity (support / core / challenge) and an Arabic + English parent-message
   draft.
5. **The teacher approves** everything before grades are published or messages
   are sent. Nothing goes out without teacher approval.
6. **Follow-up mini-checks** show whether the misconception is shrinking,
   week by week, on a class heatmap and a class pulse score.

## What it replaces

| School need today | Separate tool schools buy | In ClassPulse School |
| --- | --- | --- |
| Courses, content, assignments, gradebook, announcements | LMS | Built-in course shell, milestone folders, gradebook, calendar, messages |
| Live quiz games with leaderboards | Quiz-game app | Activity Studio live sessions with join code, timer, leaderboard |
| Polls, word clouds, Q&A | Polling / presentation app | Poll, word cloud, Q&A, ranking, scales activity types |
| Interactive lesson questions | Interactive-slides app | 17 question types inside any activity |
| Exit tickets | Forms / survey tool | Exit-ticket templates with misconception probing |
| Finding *why* students err | — (nothing) | **Pulse Intelligence**: misconception detection, grouping, remedial, parent follow-up |

## Roles

- **Admin** — school setup; add courses, teachers and classes; map subjects to
  teachers by grade, branch/track (e.g. ASP / Advanced / General) and section;
  push announcements, activities or content to selected courses; audit log.
- **Teacher** — courses and gradebook; Activity Studio; live sessions; Pulse
  tab with misconception groups, heatmap, library, before/after checks and
  parent-message approval.
- **Student** — courses, activities, live join by code, submit work or upload a
  photo/PDF of handwritten work.
- **Parent** — approved progress updates and messages in Arabic or English.

## Activity Studio — pedagogical phases

Teachers pick by **lesson phase first**, then by activity type, for any subject:

### Starter (first 5 minutes)
Retrieval practice · Do-now · Hook poll · Think–pair–share prompt · Word cloud ·
Prediction vote

### Check knowledge (during the lesson)
Live quiz game · Misconception probe (distractors built from known errors) ·
Poll · Matching pairs · Ordering / sequencing · Fill in the blank · Hotspot ·
Draw it · Collaborative board · Confidence check · Flashcards

### Exit ticket (last 5 minutes)
3-2-1 reflection · One-question check · Traffic light (got it / shaky / lost) ·
Muddiest point · Self-rating scale

Delivery modes: live teacher-paced or student-paced, named or anonymous,
join by code, timer, leaderboard / climb race, post-session report that feeds
straight into Pulse Intelligence.

## Pulse Intelligence

- **Misconception groups** — students grouped by the error behind their answers,
  not just by score.
- **Remedial activities** per group at support / core / challenge level.
- **Parent messages** drafted in Arabic and English, sent only after teacher approval.
- **Class heatmap** — students × misconceptions, colour from "gone" to
  "entrenched", with week-over-week trend arrows and click-through evidence.
- **Misconception library** — per subject: what the error looks like in answers,
  root cause, diagnostic question, remedial activity, parent-message angle.
- **Before / after mini-checks** per group and a **class pulse score** trend,
  always labelled as demo data in this prototype.

## Run it

Needs Node 18 or newer. No packages to install, no build step.

```bash
node server.js          # or: npm start
# then open http://localhost:8000
```

- `/` the product page (landing + guided tour)
- `/app` the teacher app: courses, grades, question bank, live sessions, reports.
  Laid out like the school learning platforms teachers already use: a menu on
  the side, course cards, and a course page with Content, Gradebook and Class
  register tabs.
- `/join` the student page: join a live session with a 6-digit code on any device,
  one question at a time with lettered choices (A, B, C, D)

Tests: `npm test` runs a full live session (host + three students) against the server.

## What works today

- **Teacher dashboard**: the first screen answers three questions.
  *Which students need help this week?* (low live-session results, missed
  sessions, the same mistake twice, a sudden drop on an assessment, a term
  average below the pass mark, each with a next step). *Which class is quietly
  falling behind?* (a section still above the pass mark whose marks are
  falling, whose gap to the other sections is widening, or whose live results
  dropped in the last two weeks). *Where is the timetable hurting learning?*
  (live-session results by day and period, the periods well below the rest of
  the day, and the sections that meet mostly in those periods). The logic is
  in `public/js/insights.js`.
- **Timetable and bell times**: each course has a Timetable tab (tap the
  periods it meets) and Settings has the bell times. Live sessions are tagged
  with their class so results land in the right section. ClassPulse does not
  take attendance, so "missed" means the student did not join a live session
  that their class ran.
- **Classes and rosters**: add classes and students, or paste a roster copied
  from Excel / Al Manhal (ID and name columns).
- **UAE gradebook**: Terms 1–3; assessment types Continuous assessment,
  Quiz / SBQ, Project, SSA and End-of-term exam; marks out of each total;
  term average; students below the pass mark (60 by default) flagged.
- **Al Manhal export**: one CSV per class and term, one row per student in
  student-ID order, ready to copy into the school gradebook. Check the
  columns against your Al Manhal screen; the layout is not an official format.
- **Activity builder**: multiple choice and number-answer questions, timer per
  question, and a misconception label on every wrong answer.
- **Live sessions across devices**: the teacher opens a session, students join
  at `/join` with the code, answers arrive live, the teacher reveals answers,
  points reward speed, and the leaderboard updates.
- **Misconception report**: when a session ends, students are grouped by the
  misconception behind their wrong answers, with a parent-message draft per
  group for the teacher to review and copy. Results can be added to the
  gradebook as a quiz mark (matched to the roster by name or ID).
- **Arabic and English** throughout, with right-to-left layout.
- **Saving**: everything saves in the teacher's browser at once, with backup
  download and restore. Optional cloud sync (below) makes it follow the
  teacher to any device.

Live sessions run in one of two ways. On the ClassPulse server they are kept
in memory for up to 4 hours. With Firebase set up (below) they run through
Firestore instead, so no server is needed and they work on GitHub Pages.
Either way the answer key stays with the teacher: students only receive the
question text and their own result.

## Cloud sync, sign-in and live sessions with Firebase (optional, free)

Firebase's free Spark plan needs no payment card and covers a class pilot
easily (Firestore: 1 GiB stored, 50,000 reads and 20,000 writes a day; see
https://firebase.google.com/pricing).

1. Go to https://console.firebase.google.com, **Create a project** (Google
   Analytics can be turned off). Stay on the free **Spark** plan.
2. **Build > Firestore Database > Create database**, production mode, any
   location. Then open its **Rules** tab, paste all of `firestore.rules` and
   press **Publish**.
3. **Build > Authentication > Get started > Sign-in method**, turn on:
   **Anonymous** (students joining live sessions), **Google**, and
   **Email/Password** with **Email link (passwordless sign-in)** (teachers).
4. **Authentication > Settings > Authorized domains > Add domain**: the site's
   address, for example `ibrahim82.github.io`.
5. **Project settings > General > Your apps > Web (`</>`)**, register an app
   (no Hosting needed) and copy `apiKey`, `authDomain`, `projectId` and
   `appId` into `public/config.js`. These are public values by design; the
   rules protect the data. On the Node server, set them instead as one line
   of JSON in the `FIREBASE_CONFIG` environment variable.
6. Microsoft 365 sign-in (optional): school IT registers an app in Microsoft
   Entra ID, add it under **Sign-in method > Microsoft**, then set
   `microsoftLogin: true` in `config.js` (or `ENABLE_MICROSOFT_LOGIN=true`).

Teachers sign in from **Settings**; their workspace then follows them to any
device. Without Firebase, everything still works and saves in the browser.

Data note: check the school's and regulator's data rules (UAE PDPL; ADEK
Digital Policy for Abu Dhabi schools) before storing real student data, and
use first names or initials in demos.

Testing: `npm install` then `npm run test:firebase` runs a whole live session,
cloud sync and the security rules against the local Firebase emulators (needs
Java). `npm run build:firebase` rebuilds `public/vendor/firebase.js`, the
bundled Firebase SDK, so the site doesn't depend on a CDN.

## Deploy

- **GitHub Pages**: publish the contents of `public/` (static files only).
  Live sessions need Firebase there.
- **Render (free)**: `render.yaml` describes one free Node web service (`node
  server.js`, health check `/healthz`). Render needs access to this repository
  through its GitHub app. Free services sleep when idle, so the first visit
  after a quiet spell takes up to a minute.

Scope: this is a working prototype for demonstrations and a classroom pilot,
not the production multi-school platform. School tenancy, single sign-on and
the full activity library are on the roadmap below.

## Repository layout

```
classpulse-school/
├── server.js             # web server + live sessions (no runtime dependencies)
├── package.json
├── render.yaml           # Render blueprint (free web service)
├── public/
│   ├── index.html        # product page and guided tour
│   ├── app.html          # teacher app
│   ├── join.html         # student join page
│   ├── css/app.css
│   ├── config.js         # Firebase web config for static hosting
│   ├── vendor/firebase.js # bundled Firebase SDK (npm run build:firebase)
│   └── js/               # i18n, store (saving + sync), fire (Firebase), live-core
│                         # (scoring rules), live-client (server or Firebase), app, join
├── firestore.rules       # Firestore security rules (paste into the console)
├── firebase.json         # emulator settings for tests
├── tools/firebase-entry.js
├── test/live.test.js     # server live session
├── test/firebase.test.js # Firebase mode against the emulators
├── docs/ARCHITECTURE.md
├── README.md             # this file
└── LICENSE               # Proprietary — all rights reserved
```

## Roadmap

- [x] Saved data per teacher, with optional cloud sync and sign-in
- [ ] School tenancy (Admin-provisioned rosters, Microsoft / UAE PASS SSO)
- [ ] Backend database for submissions and approvals
- [x] Real-time live sessions with student devices
- [ ] Agent marking service: rubric-based checking of typed and uploaded work
- [ ] Misconception library expansion per subject and grade
- [ ] Grade export to school record systems (teacher-approved)
- [ ] Mobile apps for students and parents
- [ ] School pilot with measured outcomes reported honestly

## Status

Prototype for demonstration and school feedback. Sample data only; simulated
file reading is labelled as such in the UI. Built for the Create AI Agents
Championship (Societal category) and for real classroom use after the pilot.

## License

Proprietary — all rights reserved. See [LICENSE](LICENSE). No permission is
granted to use, copy, modify or distribute this software without the prior
written permission of Ibrahem Nofal.
