# Personal Project Planner & Timeline Visualizer

A lightweight, self-hosted personal planner and project timeline built for `m900` (Tailscale-only). Replaces messy Notepad notes with a clean **Backlog**, an **In-Progress list**, a **Timeline / Calendar bar view**, optional **milestones**, and custom **`ntfy` deadline reminders**.

---

## Core Workflow & Features (v1)

### 1. Main Page — In-Progress List
* Displays all active (`in_progress`) projects in a clean list sorted by due date.
* Each row shows: color dot, project title, **due date** + days remaining (or overdue highlight), and optional milestone progress (e.g. `2/4`) *only if the project has milestones*.
* Quick **+ New Project** and **+ Quick Thought (Backlog)** actions right from the top bar (mobile-friendly for jotting ideas on the go over Tailscale).
* Filter/toggle to view **Paused** or **Completed** projects when needed.

### 2. Timeline / Calendar View
* Horizontal calendar timeline showing all active projects as colored **bars** spanning `start_date → due_date`.
* Vertical **"Today"** indicator line.
* Zoom toggle: **Month** / **Quarter** / **Year**.
* **Optional milestones** appear as clickable dots along a project's bar (projects with no milestones simply render as a clean bar).
* Clicking any bar or milestone opens a detail drawer/modal to edit dates, notes, status, milestones, or reminders (date pickers for v1 — no complex drag-and-drop required).

### 3. Backlog (Ideas & Random Thoughts)
* Low-friction inbox for undated thoughts, project ideas, and random notes (title + optional notes/category).
* One-click **"Move to In Progress"** prompts for a start date & due date and places the project straight onto the Main List and Timeline.

### 4. Optional Milestones & Custom `ntfy` Reminders
* **Milestones are 100% optional:** a project works fine with just a start date, due date, and notes.
* **Custom reminders per project and per milestone:** set any comma-separated reminder offsets (e.g. `7, 1` for 7 days and 1 day before the due date, or leave blank for none).
* A lightweight daily check runs inside the backend and sends clean, tappable push notifications to `http://<TS_IP>:8083/homelab` (`ntfy`), recording sent alerts in SQLite so the same reminder is never sent twice.

---

## Tech Stack & Architecture

Designed to stay minimal (~30–50 MB RAM) and mirror the Essay Coach deployment pattern:

* **Backend:** Python + **FastAPI** + **SQLite** (SQLModel or `sqlite3`)
* **Frontend:** Single-page app (**React + Vite** or vanilla HTML/CSS/JS) built and served directly by FastAPI — **one container total**
* **Auth:** None needed (bound strictly to `${TS_IP}` over Tailscale)
* **Styling:** Matches the `m900` Homepage & portfolio dark palette:
  * Background `#15131D`, Surface `#1E1B29`, Text `#ECE9FF` / `#A39FBF`, Accent `#7B6CF0`, Font `Instrument Sans`, `14px` hairline cards

---

## Database Schema (SQLite — `/data/planner.db`)

### `projects`
| Column | Type | Notes |
|---|---|---|
| `id` | `INTEGER PK` | |
| `title` | `TEXT NOT NULL` | |
| `notes` | `TEXT` | Optional markdown/plain notes |
| `status` | `TEXT NOT NULL` | `backlog` \| `in_progress` \| `paused` \| `done` |
| `color` | `TEXT` | Hex color for timeline bar (default `#7B6CF0`) |
| `start_date` | `TEXT` | ISO `YYYY-MM-DD` (nullable in `backlog`) |
| `due_date` | `TEXT` | ISO `YYYY-MM-DD` (nullable in `backlog`) |
| `remind_days` | `TEXT` | Custom offsets before `due_date`, e.g. `"7,1"` (nullable) |
| `created_at` | `TEXT` | UTC ISO timestamp |
| `updated_at` | `TEXT` | UTC ISO timestamp |

### `milestones` *(optional per project)*
| Column | Type | Notes |
|---|---|---|
| `id` | `INTEGER PK` | |
| `project_id` | `INTEGER FK` | References `projects.id` (`ON DELETE CASCADE`) |
| `title` | `TEXT NOT NULL` | |
| `target_date` | `TEXT NOT NULL` | ISO `YYYY-MM-DD` |
| `done` | `INTEGER` | `0` or `1` |
| `remind_days` | `TEXT` | Custom offsets before `target_date`, e.g. `"7,1"` (nullable) |

### `sent_reminders`
| Column | Type | Notes |
|---|---|---|
| `id` | `INTEGER PK` | |
| `target_type` | `TEXT` | `project` \| `milestone` |
| `target_id` | `INTEGER` | ID of project or milestone |
| `days_before` | `INTEGER` | Offset that was triggered (e.g. `7`) |
| `target_date` | `TEXT` | Snapshot of date (so moving a due date re-enables reminders) |
| `sent_at` | `TEXT` | UTC ISO timestamp |

*(Unique constraint on `(target_type, target_id, days_before, target_date)` prevents duplicate alerts while automatically re-arming if you reschedule a deadline.)*

---

## API Endpoints

```text
GET    /api/projects                  # list projects (?status=in_progress|backlog|done|all) + milestones
POST   /api/projects                  # create project or backlog item
PATCH  /api/projects/{id}             # update fields, dates, status (incl. promoting from backlog)
DELETE /api/projects/{id}             # delete project + its milestones

POST   /api/projects/{id}/milestones  # add optional milestone
PATCH  /api/milestones/{id}           # toggle done, edit title/date/reminders
DELETE /api/milestones/{id}           # delete milestone

POST   /api/reminders/test            # send a test ntfy notification
```

---

## Reminder Worker (`ntfy`)

* Runs on a lightweight background schedule inside the container (e.g., daily at `09:00 Europe/Bratislava`, plus on startup).
* Checks all `in_progress` projects and unfinished milestones:
  * If `(due_date - today).days == d` for any `d` in `remind_days` and not yet in `sent_reminders`:
    * `POST ${NTFY_URL}` (e.g. `http://<TS_IP>:8083/homelab`)
    * Headers: `Title: Planner — <Project Title>`, `Click: http://m900:8098`, `Tags: calendar`
    * Body: `"<Title> is due in <d> days (<YYYY-MM-DD>)"`
    * Inserts row into `sent_reminders`.

---

## Project Directory Structure

```text
planner/
├── README.md
├── Dockerfile
├── compose.yaml
├── .env.example
├── backend/
│   ├── requirements.txt
│   └── app/
│       ├── main.py           # FastAPI app + static frontend serving
│       ├── db.py             # SQLite setup & migrations
│       ├── models.py         # Pydantic/SQLModel schemas
│       ├── routes.py         # Projects & milestones CRUD
│       └── reminders.py      # Background ntfy reminder loop
└── frontend/
    ├── package.json
    ├── index.html
    └── src/
        ├── App.jsx
        ├── api.js
        ├── styles.css
        └── components/
            ├── ProjectList.jsx    # Main in-progress list view
            ├── TimelineView.jsx   # Horizontal calendar bar view
            ├── BacklogView.jsx    # Undated ideas & quick capture
            └── ProjectModal.jsx   # Create/edit project + optional milestones + reminders
```

---

## Deployment on `m900`

* **Folder:** `~/services/planner/`
* **Port:** `${TS_IP}:8098:8000` (Tailscale-only; port `8098` is free on `m900`)
* **Data volume:** `./data:/data` (automatically backed up nightly at 02:30 by `restic`)
* **`.env` variables:**
  ```env
  TS_IP=100.x.x.x
  TZ=Europe/Bratislava
  NTFY_URL=http://100.x.x.x:8083/homelab
  APP_URL=http://m900:8098
  REMINDER_HOUR=9
  ```
* **Homepage card:** add `Planner` (`http://m900:8098`) under `Core` in `~/services/homepage/config/services.yaml`.

---

## Ideas for v2 (Later)
* Drag-to-resize project bars and drag milestones directly on the timeline
* Tags / categories (e.g. `Uni`, `Homelab`, `Coding`, `Personal`) with color presets
* Recurring reminders / overdue daily digest
* Keyboard shortcut (`N`) for instant backlog capture
