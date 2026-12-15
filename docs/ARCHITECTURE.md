# ClassPulse School — Architecture

## Product shape

ClassPulse School is a subscription platform for schools that unifies three
product categories schools currently buy separately, plus one new layer:

1. **LMS core** — courses, content/milestone folders, assignments with
   collection, gradebook, announcements, discussions, calendar, messages,
   roster management, reports, audit log.
2. **Interactive activities** — Activity Studio organised by pedagogical phase
   (Starter / Check knowledge / Exit ticket), 17 question types, live sessions
   with join codes, leaderboards and post-session reports.
3. **Pulse Intelligence** — the agent layer: rubric-based checking of student
   work, misconception detection, grouping by error type, remedial activity
   generation, bilingual parent-message drafting, and week-by-week follow-up
   (heatmap, before/after mini-checks, class pulse score).

The differentiator is layer 3. Layers 1–2 make the platform a credible
replacement for existing subscriptions; layer 3 is why a school switches.

## Roles and permissions

| Capability | Admin | Teacher | Student | Parent |
| --- | :---: | :---: | :---: | :---: |
| School setup, courses, teachers, classes | ✓ | | | |
| Subject → teacher/grade/branch/section mapping | ✓ | | | |
| Push content to courses | ✓ | | | |
| Create activities, launch live sessions | | ✓ | | |
| Mark / approve grades, feedback, parent messages | | ✓ | | |
| Join live session, submit work, upload photo/PDF | | | ✓ | |
| View approved progress and messages | | | | ✓ |

**Approval rule (non-negotiable):** the agent prepares; the teacher approves.
No grade, feedback, record entry, or parent message is published or sent
without explicit teacher approval.

## Core loop (data flow)

```
Teacher creates activity (phase, type, rubric)
        │
Students respond live / submit work (typed, photo, PDF)
        │
Agent checks against rubric → score + misconception label per student
        │
Grouping by misconception → remedial activity + parent draft per group
        │
Teacher reviews & approves (grades, feedback, messages)
        │
Follow-up mini-check next week → heatmap cell cools or stays hot
        │
Class pulse score trend + before/after per group
```

## This repository (prototype)

- `server.js` — plain Node server (no dependencies): serves `public/` and runs
  live sessions in memory over Server-Sent Events (`/api/live/...`). The
  answer key never leaves the server; students receive question text and
  options only.
- `public/js/live-core.js` — the live-session rules (sanitising, scoring,
  stats, misconception report), shared by the server and the browser.
- `public/js/live-client.js` — one interface for live sessions with two
  backends: the server, or Firestore when Firebase is configured. In Firebase
  mode the teacher's browser keeps the answer key, scores answers from their
  server timestamps and writes each student's result; `firestore.rules` lets
  students read only the session's current question and their own records,
  and accepts one answer per question while it is open.
- `public/index.html` — product page and guided tour (demo data).
- `public/app.html` — teacher app: classes, rosters, UAE gradebook (Terms 1–3,
  CA / Quiz-SBQ / Project / SSA / EoT), Al Manhal CSV export, activity
  builder with misconception labels, live host screen, session reports.
- `public/join.html` — student page for live sessions.
- `public/js/store.js` — the teacher's workspace saved in the browser
  (localStorage), with optional sync of the same document to Firestore
  (`workspaces/{uid}`, one document per signed-in teacher).
- Bilingual Arabic (RTL) / English (LTR); all UI strings live in
  `public/js/i18n.js`.

## Production architecture (planned)

```
┌─────────────┐   ┌──────────────────┐   ┌────────────────────┐
│ Web / mobile │──▶│ API (auth, RBAC) │──▶│ PostgreSQL          │
│ clients      │   │                  │   │ courses, activities,│
└─────────────┘   │  Live sessions   │   │ submissions, groups,│
                  │  (WebSockets)    │   │ approvals, audit    │
                  └────────┬─────────┘   └────────────────────┘
                           │
                  ┌────────▼─────────┐   ┌────────────────────┐
                  │ Agent service    │──▶│ Misconception       │
                  │ rubric marking,  │   │ library (per subject│
                  │ misconception    │   │ / grade, versioned) │
                  │ classification,  │   └────────────────────┘
                  │ remedial + parent│
                  │ draft generation │
                  └──────────────────┘
```

### Key design decisions

- **Multi-tenancy by school** from day one; Admin provisions rosters
  (CSV import / SIS sync later), teachers never self-register students.
- **Misconception library as data**: each entry has subject, grade band, what
  the error looks like in answers, root cause, diagnostic question, remedial
  activity template, parent-message angle, severity. The agent classifies
  against the library; teachers can attach library entries to activities so
  they are tracked on the heatmap.
- **Approval as a first-class state**: every agent output (grade, feedback,
  group, remedial, parent message) is `draft → teacher-approved → published`.
  The audit log records who approved what, when.
- **Evidence-linked heatmap**: every heatmap cell links to the student answer
  excerpt, marking rationale and follow-up status, so a teacher can always
  ask "why does it think that?" and get the receipt.
- **Honest metrics**: demo/sample data is labelled in the UI; production
  reporting distinguishes measured outcomes from model estimates. No accuracy
  or learning-gain claim ships without measured pilot data behind it.
- **Bilingual by construction**: Arabic/English strings, RTL layout, and
  parent messages generated in both languages for teacher choice.

### Data model (sketch)

- `School`, `User(role)`, `Class(grade, branch, section)`, `Course`,
  `Enrollment`, `SubjectMapping(teacher, subject, grade, branch, section, course)`
- `Activity(phase, type, rubric, course)`, `Question`, `LiveSession(join_code)`,
  `Response`, `Submission(file?, transcription?)`
- `Marking(score, feedback, misconception_id, status: draft|approved|published)`
- `MisconceptionGroup`, `RemedialActivity(level)`, `ParentMessage(lang, status)`
- `FollowUpCheck(week, before, after)`, `PulseScore(week)`, `AuditLog`

## Roadmap

1. Accounts, school tenancy, roster import
2. Backend API + database; persist activities, submissions, approvals
3. Real-time live sessions across student devices
4. Agent marking service (typed work first, then photo/PDF reading)
5. Misconception library expansion (Math, Science, English, CS, Arabic…)
6. Teacher-approved grade export to school record systems
7. Student/parent mobile apps
8. School pilot; publish measured results, including where it does not work yet
