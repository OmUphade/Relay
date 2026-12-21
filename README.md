# Relay

**An equipment lending desk for media clubs, college labs and small studios.**

A camera is missing from the shelf ten minutes before a shoot. Someone remembers lending it out, but the borrower’s name is buried in a group chat. Relay lets the desk operator search the camera’s asset ID, see who has it and check when it’s due back.

Each physical item has its own ID. Two identical cameras can be on different loans, and two operators cannot issue the same camera at once.

![Relay inventory with available, checked-out and overdue equipment](docs/inventory.png)

## What you can do

- Register equipment by name, category and unique asset ID.
- Search by asset ID, item name or borrower. Combine category and availability filters.
- Check out an available item with a borrower and return deadline.
- Find overdue items and confirm returns before making equipment available again.
- Review time-stamped activity, including earlier borrowers after the equipment comes back.

## Run locally

Use Node.js 24 with npm and a running MongoDB server. MongoDB Community on localhost works with the defaults. You can also use an Atlas database.

1. Download the ZIP and extract it. On GitHub, use **Code → Download ZIP**. Open a terminal in the folder containing `package.json`.
2. Install the locked dependencies.

   ```sh
   npm ci
   ```

3. Start MongoDB. The default connection is `mongodb://127.0.0.1:27017/relay`. If you have Docker, you can start a local instance with this command.

   ```sh
   docker run -d --name relay-mongo -p 127.0.0.1:27017:27017 -v relay-data:/data/db mongo:7
   ```

   For a custom connection, copy `.env.example` to `.env` and set `MONGODB_URI` with the database name in the path. On Windows PowerShell, use `Copy-Item .env.example .env`. On macOS or Linux, use `cp .env.example .env`. For Atlas, allow your client IP and give the database user read/write access. Keep credentials out of Git.

4. Optionally load 12 fictional assets with dates relative to the seed date. Running this again skips existing asset IDs.

   ```sh
   npm run seed
   ```

5. Start the development server and open [Relay](http://127.0.0.1:4000). Express serves the API and Vite serves React on the same port. Restart after changing server code or environment settings.

   ```sh
   npm run dev
   ```

To run the compiled interface, stop the development server first.

```sh
npm run build
npm start
```

If the server cannot open the database, check the MongoDB service, connection string and permissions. If port 4000 is busy, set `PORT` in `.env` and open that port instead.

## Screenshots

Captured from the running application with the seeded demo inventory:

- **Inventory view:** shown at the top of this README ([docs/inventory.png](docs/inventory.png))
- **Checkout form:** [docs/checkout.png](docs/checkout.png)
- **Mobile activity log:** [docs/activity.png](docs/activity.png)

![Checkout form](docs/checkout.png)

<p align="center">
  <img src="docs/activity.png" alt="Mobile activity log" width="380" />
</p>

### Quick walkthrough

1. Search **AUD-002**. Select **Check out**, enter a borrower and choose tomorrow’s date.
2. Reload the page and search for the borrower. Confirm the loan persisted.
3. Click **Return** and confirm. Open **Activity** and search **AUD-002** to see both events.
4. Return to **Inventory** and select **Overdue** to see which borrowers need a reminder.

## Stack and structure

| Layer | Implementation |
| --- | --- |
| Interface | React 19, Vite 7, CSS, Lucide, locally bundled Inter |
| API | Node.js, Express 5, JSON over HTTP |
| Storage | MongoDB with the official Node.js driver |
| Tests | Node test runner, built-in fetch and an isolated mongod process |

- `client/main.jsx` owns inventory state, search, filters and navigation. `Inventory.jsx` renders inventory and activity. `Editor.jsx` handles forms and `api.js` handles HTTP.
- `server/index.js` starts the HTTP service. `server/app.js` receives a MongoDB collection so tests can supply their own database.
- `server/db.js` creates the unique asset index. `server/validation.js` checks input before writes. `server/seed.js` supplies optional demo data.
- `shared.js` defines categories and UTC date rules. `test/api.test.js` exercises the HTTP API and checks stored documents.

### Why one document per asset?

The current loan and recent activity belong to the same physical item. A conditional MongoDB update changes the loan and appends an event atomically. Checkout requires a null loan. Return requires the exact current loan ID. If a browser repeats yesterday’s return after a new checkout, the update matches nothing and the API responds with 409. The new loan stays intact.

Overdue status is computed from the due date. An item due today stays current until the next UTC day. The interface checks the date every 30 seconds. **Checked out** counts active loans that are still on time. **Overdue** counts the remaining active loans.

### API reference

Send JSON with `Content-Type: application/json`. Use the document’s `_id` for `:id`, separate from its printed asset tag.

| Method | Path | Body | Success |
| --- | --- | --- | --- |
| GET | `/api/items` | None | 200, inventory array |
| POST | `/api/items` | `{"name":"Sony FX3","tag":"CAM-015","category":"Camera"}` | 201, created item |
| POST | `/api/items/:id/checkout` | `{"borrower":"Alex","due":"2099-01-01"}` | 200, item with loan |
| POST | `/api/items/:id/return` | `{"loanId":"<current loan.id>"}` | 200, item with null loan |

Errors use an `error` message. Common responses include 400 for invalid data, 404 for a missing item, 409 for duplicate IDs or conflicting loans and 413 for bodies above 8 KB. Asset IDs are normalized to uppercase. Names are limited to 80 characters, tags to 20 and borrowers to 60.

## Testing

```sh
npm test
```

The first run downloads a MongoDB 7.0.24 binary if absent. The suite uses an isolated temporary database and ignores the application connection string. On Windows machines with MongoDB 8 already installed locally, pass `MONGOMS_SYSTEM_BINARY` to reuse the local `mongod.exe`:

```powershell
$env:MONGOMS_SYSTEM_BINARY="C:\Program Files\MongoDB\Server\8.0\bin\mongod.exe"
npm test
```

### Automated test suite — 11 / 11 passing

| # | Test case (`test/api.test.js`) | Verified behavior |
| --- | --- | --- |
| 1 | Required fields, types, category and asset format | Rejects invalid inputs with `400` |
| 2 | Normalization, unique index and persistence | Trims/uppercases tags, persists, rejects duplicates with `409` |
| 3 | Simultaneous duplicate tags differing only by case and whitespace | Returns one `201`, one `409` and stores one document |
| 4 | Invalid IDs, missing records and invalid due dates | Returns `400` / `404` appropriately |
| 5 | Simultaneous checkouts, returns, stale requests and event consistency | Atomic `200`/`409` checkout and stale-return protection |
| 6 | Simultaneous returns clear the loan and record exactly one return | Returns one `200`, one `409` and one `Returned` event |
| 7 | Due dates remain current until the end of the UTC day | Status transitions accurately on UTC day boundary |
| 8 | Full history drops the oldest entry and keeps the new checkout | Enforces `$slice: -100` retention limit |
| 9 | Item becomes overdue at the next UTC date across a year boundary | `2026-12-31` → `2027-01-01` rolls to `Overdue` |
| 10 | Oversized payloads, malformed JSON and unknown API routes | Returns `413`, `400` and `404` |
| 11 | Return rejects invalid `loanId`, missing equipment and already-available items | Returns `400`, `404` and `409` |

### Additional live checks performed

- **Concurrent checkout test against live server + MongoDB:** two simultaneous checkouts for temporary item `TMP-CONC` returned `HTTP 200, HTTP 409` (`TMP-CONC` removed afterward, keeping 12 demo items).
- **Production build & smoke test:** `npm run build` succeeded (`dist/` compiled cleanly), `GET /` returned `HTTP 200` and `GET /api/items` returned all 12 seeded items.

## AI-Assisted Development with Code0

Interactive analysis, code review and test authoring were performed with the official [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) (`frigga.code0`, version 2.3.5) inside VS Code, alongside its static analysis output in [docs/code0-analysis.json](docs/code0-analysis.json).

| Activity | Focus | Result | Screenshots |
| --- | --- | --- | --- |
| [1. Architecture Analysis](#1-application-architecture-analysis) | MERN structure & request lifecycle | Mapped full stack & trade-offs | 4 captures (`1.0`–`1.3`) |
| [2. Backend API Review](#2-backend-api-review) | Validation, status codes & DB ops | Verified routes; noted edge cases | 4 captures (`2.0`–`2.3`) |
| [3. MongoDB Concurrency](#3-mongodb-concurrency-handling) | Atomic updates & stale returns | Verified `HTTP 200 / 409` live | 4 captures (`3.0`–`3.3`) |
| [4. Frontend Review](#4-frontend-review-and-improvement) | State, a11y & minimal UI | Memoized filters & improved a11y | 2 captures (`4.0`–`4.1`) |
| [5. Testing & Debugging](#5-testing-and-debugging) | Missing edge cases & `node:test` | **11 / 11 tests passing** | 3 captures (`5.0`–`5.2`) |

### 1. Application Architecture Analysis

**Objective:** Understand the complete application architecture and request-response lifecycle.

**How Code0 helped:** Code0 mapped the full MERN-style structure (`client/`, `server/`, `test/`, `shared.js`), traced how Express 5 serves both the REST API and React/Vite UI on port 4000, and flagged key trade-offs: client-side filtering without pagination, no edit/delete endpoints, embedded history capped at 100 events, `save()` prepending updated items regardless of `_id` sort order and local-only production readiness (no HTTPS/auth/rate limiting).

**Independent verification:** Manually inspected `client/main.jsx`, `client/api.js`, `server/app.js` and `server/db.js` to trace how `fetch('/api/items' + path)` reaches Express 5, passes validation and writes to the `relay.equipment` MongoDB collection with its unique `{ tag: 1 }` index.

**Outcome:** Confirmed the single-server architecture and its documented scope trade-offs. No files were modified in this activity.

![Code0 architecture analysis summary](docs/code0/1.3.png)

<details>
<summary>View all 4 screenshots for Activity 1</summary>

![Activity 1 — prompt and mapping](docs/code0/1.0.png)
![Activity 1 — architecture and folder structure](docs/code0/1.1.png)
![Activity 1 — frontend architecture](docs/code0/1.2.png)
![Activity 1 — weaknesses and summary](docs/code0/1.3.png)

</details>

### 2. Backend API Review

**Objective:** Review all Express.js endpoints for validation, HTTP status codes, duplicate handling, error responses and database operations.

**How Code0 helped:** Code0 reviewed all four endpoints (`GET /api/items`, `POST /api/items`, `POST /api/items/:id/checkout`, `POST /api/items/:id/return`), verified atomic `findOneAndUpdate()` and unique-index `11000` → `409` handling, and flagged three concrete edge cases: `null` JSON bodies causing HTTP 500 instead of 400 in `server/validation.js`, `ObjectId.isValid()` accepting some 12-character non-hex strings and the extra `findOne()` read before the atomic return update.

**Independent verification:** Reviewed `server/app.js` and `server/validation.js`, and sent live requests against the running Express server and MongoDB: invalid item payload (`400`), duplicate asset tag `CAM-001` (`409`) and unknown `/api/*` route (`404`).

**Outcome:** Confirmed proper validation, normalization and error handling across all core routes, and documented the `null` body and 12-character `ObjectId.isValid()` edge cases as follow-up improvements. No files were modified in this activity.

![Code0 backend API review summary](docs/code0/2.3.png)

<details>
<summary>View all 4 screenshots for Activity 2</summary>

![Activity 2 — prompt](docs/code0/2.0.png)
![Activity 2 — genuine edge cases](docs/code0/2.1.png)
![Activity 2 — endpoint behavior table](docs/code0/2.2.png)
![Activity 2 — database operations and recommendations](docs/code0/2.3.png)

</details>

### 3. MongoDB Concurrency Handling

**Objective:** Analyse the checkout and return implementation for race conditions, atomic updates and stale return requests.

**How Code0 helped:** Code0 analysed the conditional `findOneAndUpdate()` queries (`{ loan: null }` for checkout and `{ 'loan.id': new ObjectId(id) }` for return), explaining why MongoDB document-level atomicity guarantees mutual exclusion without multi-document transactions. It also noted the small race window where `server/app.js` reads `current.loan.borrower` before the atomic return update, plus the extra `findOne()` used to distinguish `404` from `409`.

**Independent verification:** Inspected `transition()` in `server/app.js` and sent two simultaneous checkout requests against the same temporary available asset (`TMP-CONC`) on the live server.

**Outcome:** The concurrent checkout produced `HTTP 200, HTTP 409`, confirming MongoDB prevents double-checkout and stale returns leave newer loans intact. Temporary record `TMP-CONC` was removed afterward so the demo dataset remained at 12 items.

![Code0 MongoDB concurrency conclusion](docs/code0/3.3.png)

<details>
<summary>View all 4 screenshots for Activity 3</summary>

![Activity 3 — prompt and checkout concurrency](docs/code0/3.0.png)
![Activity 3 — sequential atomic update](docs/code0/3.1.png)
![Activity 3 — return concurrency](docs/code0/3.2.png)
![Activity 3 — race analysis and conclusion](docs/code0/3.3.png)

</details>

### 4. Frontend Review and Improvement

**Objective:** Review the React components for state management, unnecessary re-renders, accessibility, responsive design and form handling while preserving the minimal visual design.

**How Code0 helped:** Code0 reviewed the React components and CSS without recommending extra state libraries or dependencies. It confirmed the existing `useMemo` filtering, `:focus-visible` outlines, labels, modal semantics and busy states were solid, and noted practical UX improvements: keeping cached rows visible during refresh/errors, preserving row position on update, adding column labels on narrow mobile layouts, trimming whitespace-only inputs before submit and checking dialog focus return on close.

**Independent verification:** Reviewed all React components and CSS, implemented minimal accessibility and state improvements (no cards, gradients, neon colours or new dependencies), and rebuilt with `npm run build` (`vite build` succeeded cleanly).

**Outcome:** Memoized filtered/sorted lists with `useMemo` and skipped empty notice timers in `client/main.jsx`; added stable composite keys, `scope="col"`, `aria-label` on row actions and `aria-hidden="true"` on decorative icons in `client/Inventory.jsx`; added `autoFocus` and `aria-busy` in `client/Editor.jsx`; and added `:focus-visible` outlines in `client/style.css`.

![Code0 frontend review summary](docs/code0/4.1.png)

<details>
<summary>View all 2 screenshots for Activity 4</summary>

![Activity 4 — prompt](docs/code0/4.0.png)
![Activity 4 — review findings](docs/code0/4.1.png)

</details>

### 5. Testing and Debugging

**Objective:** Identify missing edge cases in the existing automated test suite and implement two additional meaningful tests using `node:test`.

**How Code0 helped:** Code0 reviewed `test/api.test.js` and added two integration tests using the existing `node:test` harness without changing production code: (1) simultaneous creates with tags differing only by case/whitespace (`201`, `409`, 1 stored item), and (2) simultaneous returns for the same loan (`200`, `409`, cleared loan, 1 return event). It also noted remaining edge-case candidates (`null` JSON bodies, 12-char non-hex IDs, exact field-length boundaries and cross-item return loan IDs).

**Independent verification:** Verified both new tests alongside the HTTP middleware error (`413`/`400`/`404`) and return edge-case tests by running `npm test` against local MongoDB 8.0 (`MONGOMS_SYSTEM_BINARY`).

**Outcome:** All **11 of 11** automated tests passed (0 failed, 0 skipped).

![Code0 test additions and 11 passing tests](docs/code0/5.2.png)

<details>
<summary>View all 3 screenshots for Activity 5</summary>

![Activity 5 — prompt and test writer](docs/code0/5.0.png)
![Activity 5 — running npm test](docs/code0/5.1.png)
![Activity 5 — validation result](docs/code0/5.2.png)

</details>

## Scope and limitations

Relay is designed for a trusted local desk. It binds to loopback and has no accounts or permissions. Keep borrower data private and add authentication before exposing the service to a network. Changes from other browsers require a refresh. The small-inventory design loads all items and retains only the most recent 100 events per item. There is no asset editing, deletion, reservation calendar or automated reminder service.
