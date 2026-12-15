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

No build step, no dependencies. Open the app:

```bash
# option 1: just open the file
open index.html        # macOS   (xdg-open on Linux)

# option 2: serve it locally
python3 -m http.server 8000
# then visit http://localhost:8000
```

`index.html` is a single self-contained file (vanilla HTML/CSS/JS): a
standalone demonstration of the product concept that can be reviewed and
deployed anywhere static hosting works, including GitHub Pages. It is a
condensed demo of the fuller ClassPulse School prototype, not the production
multi-school platform; saved accounts, tenancy and the full activity library
live in the roadmap below.

## Repository layout

```
classpulse-school/
├── index.html            # the standalone interactive app (landing + 4 roles)
├── README.md             # this file
├── LICENSE               # Proprietary — all rights reserved
└── docs/
    └── ARCHITECTURE.md   # product + technical architecture, data model, roadmap
```

## Roadmap

- [ ] Real accounts and school tenancy (Admin-provisioned rosters, SSO)
- [ ] Backend API + database for courses, activities, submissions, approvals
- [ ] Real-time live sessions (WebSockets) with student devices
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
