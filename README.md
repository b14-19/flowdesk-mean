# FlowDesk

**Role-aware operations ticket workflow — Angular · TypeScript · Node.js · Express · MongoDB**

FlowDesk is an independent portfolio demonstration for managing operational service requests in a fictional industrial workspace. It makes ticket status, ownership, priorities and deadlines easy to see while applying workflow rules server-side.

![Architecture and lifecycle diagram](docs/architecture.svg)

## What it demonstrates

- Responsive Angular dashboard with live metrics, status distribution, department load and a searchable/filterable queue.
- Supervisor workflows: create requests, edit details, assign owners, approve, close and reopen tickets, and delete closed requests.
- Operator workflows: start assigned tickets and submit work for review. Viewer is read-only. Permissions and valid transitions are enforced by the API, not only by the buttons.
- Service targets calculated from priority, overdue indicators, audit history and optimistic version checks to prevent stale edits.
- Express JSON REST API with typed Angular client models, validation, error responses and separate domain and repository layers.
- Optional MongoDB persistence through Mongoose; **in-memory mode works without any database**.
- Repeatable setup using a lockfile, seven automated HTTP API tests, production smoke test and GitHub Actions workflow.

All tickets, people and operational records are synthetic. This is not based on HBL code, railway client information, or real patient data.

## Run locally

Prerequisite: Node.js 22 LTS recommended (the tested environment had Node.js 24.24.0, npm 11.21.3).

```bash
npm ci
npm test
npm run build
npm run test:smoke
npm start
```

Open **http://localhost:3000**. The server binds to loopback by design. Ten synthetic tickets are seeded in memory on start; changes reset on restart.

For development, run these commands in separate terminals:

```bash
npm run dev:api
npm run dev:web
```

Open http://localhost:4200. Angular dev server proxies /api to port 3000.

### Optional MongoDB storage

Docker with Compose is required for this option:

```bash
docker compose up -d
# Linux/macOS
MONGODB_URI=mongodb://127.0.0.1:27017/flowdesk_demo npm start

# PowerShell
$env:MONGODB_URI = "mongodb://127.0.0.1:27017/flowdesk_demo"
npm start
```

The separate demo database receives the same fictional records on the first run and persists future changes. If MongoDB is explicitly configured and unavailable, startup fails with a clear connection error rather than silently falling back. Use `docker compose down` to stop the local database. Do not reuse a production database.

## Try this 90-second demonstration

1. Scan active, review, overdue and critical summary cards.
2. Filter by department or search for "sensor."
3. Open a ticket to inspect ownership, service target and audit events.
4. As Supervisor, create a new High priority ticket and assign a fictional owner.
5. Move the ticket to In progress and then In review. Switch to Viewer to see restricted actions.
6. Switch back to Supervisor, resolve and close the ticket, and inspect the complete history. Delete is only available once Closed.

## Technical design

| Layer | Responsibility |
|---|---|
| Angular standalone component | Typed data models, navigation, filters, validation and interaction |
| Express router | Role checks, JSON contract, request validation, HTTP error handling |
| Domain logic | Allowed transitions, service deadlines, audit entries, summaries |
| Repository adapter | In-memory Map for lightweight demos or Mongoose MongoDB models |
| Automated verification | Real HTTP requests against fresh seeded memory stores, compiled Angular serving smoke check |

A version number is required for updates, workflow actions and deletion. The repository compares the saved version before applying a write; stale requests return HTTP 409. The audit trail records the action, role and timestamp. Priority changes recalculate the service target from the original creation timestamp.

### Demo access roles

| Role | Permitted actions |
|---|---|
| Supervisor | Read/create/edit, all allowed status transitions, delete closed records |
| Operator | Read, start an assigned ticket, submit in-progress work for review |
| Viewer | Read only |

For local demonstration, the role arrives as an `X-Demo-Role` header. **It is not authentication or a production authorization model.** Do not deploy publicly without real authentication, server-side identity-based authorization, rate limiting, CSRF considerations and operational monitoring.

The happy-path lifecycle is Open → In progress → In review → Resolved → Closed. Supervisor-only reverse transitions allow corrections and reopening.

### REST API

| Method | Path | Notes |
|---|---|---|
| GET | /api/health | Service and storage status |
| GET | /api/config | Allowed roles, choices and transition map |
| GET | /api/summary | Global counts grouped by status/department |
| GET | /api/tickets | Optional search/status/priority/department query |
| GET | /api/tickets/:id | Single ticket with audit trail |
| POST | /api/tickets | Create (Supervisor) |
| PATCH | /api/tickets/:id | Edit allowed fields; version required |
| POST | /api/tickets/:id/transition | Target status and version required |
| DELETE | /api/tickets/:id | Closed tickets only, Supervisor, version required |

Example request:

```bash
curl -X POST http://localhost:3000/api/tickets \
  -H 'Content-Type: application/json' \
  -H 'X-Demo-Role: supervisor' \
  -d '{"title":"Training desk request","description":"Synthetic ticket for a recruiter walkthrough.","department":"IT Operations","priority":"Medium","assignee":"Kiran Rao"}'
```

Status responses include 400 for invalid fields, 403 for restricted action, 404 for missing ticket and 409 for conflicting state/version.

## Verification

- Node test runner: **7 passing HTTP API tests** covering seeded metrics, combined filters, field and role validation, create/edit/audit, optimistic version conflicts, workflow transitions, assignment and closed-ticket deletion.
- Angular production build: successful with strict template compilation, ~250 kB initial bundle (70 kB estimated compressed transfer by build tool).
- Production smoke: compiled Angular HTML and scripts served through Express, health and synthetic summary endpoints checked.
- Limitations: MongoDB mode uses a documented adapter and local Compose file but was not runtime-tested because Docker/mongod were unavailable in the build environment. The cloud browser could not access the build environment's local loopback service, so visual/manual browser interaction was not verified; the compiled frontend and HTTP entry point were verified instead.

## Repository organization

```text
client/src/        Angular UI, styles and entrypoint
server/domain.js   Ticket validation, transitions, deadlines and audit
server/repository.js  Memory and Mongoose storage adapters
server/app.js      Express API and compiled frontend serving
server/index.js    Runtime startup
tests/             HTTP integration tests and production smoke
docs/              Architecture illustration
.github/workflows/ Build and test workflow
```

## Portfolio note

Created as an AI-assisted independent portfolio demonstration for Sai Rithwik Godasi. No commercial deployment, employer ownership, production certification or claim of independent authorship is implied. Review and run the code before discussing it in interviews; explain the design and meaningful improvements in your own words.

MIT licensed. All data are fictional.
