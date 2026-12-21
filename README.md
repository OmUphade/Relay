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

## Screenshots and one-minute demo

These screenshots were captured from the running application with the demo inventory.

1. Search **AUD-002**. Select **Check out**, enter a borrower and choose tomorrow’s date.
2. Reload the page and search for the borrower. Confirm the loan persisted.
3. Click **Return** and confirm. Open **Activity** and search **AUD-002** to see both events.
4. Return to **Inventory** and select **Overdue** to see which borrowers need a reminder.

[View the checkout form](docs/checkout.png) · [View mobile activity](docs/activity.png)

![Checkout form](docs/checkout.png)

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

The first run downloads a MongoDB 7.0.24 binary if absent. The suite uses an isolated temporary database and ignores the application connection string. On Windows machines with MongoDB 8 already installed locally, you can pass `MONGOMS_SYSTEM_BINARY` to reuse the local `mongod.exe`. Eleven tests cover field validation, normalization and unique index, simultaneous duplicate tags differing only by case and whitespace, invalid IDs and dates, concurrent checkout and stale returns, simultaneous returns, UTC status, the 100-event retention limit, a year boundary, HTTP middleware error responses (413/400/404) and return edge cases.

Browser checks during development covered adding an item, duplicate ID recovery, checkout, persistence across reload, return, activity search, category and status filters, and horizontal overflow at six widths from 320 to 1440 pixels. These checks ran in Chromium against both development and compiled builds. The browser checks are separate from `npm test`.

## AI-Assisted Development with Code0

Interactive analysis, code review and test authoring used the official [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) (`frigga.code0`, version 2.3.5) inside VS Code, alongside its static analysis output in [docs/code0-analysis.json](docs/code0-analysis.json). Captured VS Code screenshots are organized in `docs/code0/` (`1.0.png`–`1.3.png`, `2.0.png`–`2.3.png`, `3.0.png`–`3.3.png`, `4.0.png`–`4.1.png`, `5.0.png`–`5.2.png`).

### 1. Application Architecture Analysis

**Objective**

Understand the complete application architecture and request-response lifecycle.

**How Code0 helped**

Code0 mapped the full MERN-style structure (`client/`, `server/`, `test/`, `shared.js`), traced how Express 5 serves both the REST API and React/Vite UI on port 4000, and flagged key trade-offs: client-side filtering without pagination, no edit/delete endpoints, embedded history capped at 100 events, `save()` prepending updated items regardless of `_id` sort order and local-only production readiness (no HTTPS/auth/rate limiting). Screenshots: `docs/code0/1.0.png`–`1.3.png`.

**Independent verification**

Manually inspected `client/main.jsx`, `client/api.js`, `server/app.js` and `server/db.js` to trace how `fetch('/api/items' + path)` reaches Express 5, passes validation and writes to the `relay.equipment` MongoDB collection with its unique `{ tag: 1 }` index.

**Outcome**

Confirmed the single-server architecture and its documented scope trade-offs. No files were modified in this activity.

### 2. Backend API Review

**Objective**

Review all Express.js endpoints for validation, HTTP status codes, duplicate handling, error responses and database operations.

**How Code0 helped**

Code0 reviewed all four endpoints (`GET /api/items`, `POST /api/items`, `POST /api/items/:id/checkout`, `POST /api/items/:id/return`), verified atomic `findOneAndUpdate()` and unique-index `11000` → `409` handling, and flagged three concrete edge cases: `null` JSON bodies causing HTTP 500 instead of 400 in `server/validation.js`, `ObjectId.isValid()` accepting some 12-character non-hex strings and the extra `findOne()` read before the atomic return update. Screenshots: `docs/code0/2.0.png`–`2.3.png`.

**Independent verification**

Reviewed `server/app.js` and `server/validation.js`, and sent live requests against the running Express server and MongoDB: invalid item payload (`400`), duplicate asset tag `CAM-001` (`409`) and unknown `/api/*` route (`404`).

**Outcome**

Confirmed proper validation, normalization and error handling across all core routes, and documented the `null` body and 12-character `ObjectId.isValid()` edge cases as follow-up improvements. No files were modified in this activity.

### 3. MongoDB Concurrency Handling

**Objective**

Analyse the checkout and return implementation for race conditions, atomic updates and stale return requests.

**How Code0 helped**

Code0 analysed the conditional `findOneAndUpdate()` queries (`{ loan: null }` for checkout and `{ 'loan.id': new ObjectId(id) }` for return), explaining why MongoDB document-level atomicity guarantees mutual exclusion without multi-document transactions. It also noted the small race window where `server/app.js` reads `current.loan.borrower` before the atomic return update, plus the extra `findOne()` used to distinguish `404` from `409`. Screenshots: `docs/code0/3.0.png`–`3.3.png`.

**Independent verification**

Inspected `transition()` in `server/app.js` and sent two simultaneous checkout requests against the same temporary available asset (`TMP-CONC`) on the live server.

**Outcome**

The concurrent checkout produced `HTTP 200, HTTP 409`, confirming MongoDB prevents double-checkout and stale returns leave newer loans intact. Temporary record `TMP-CONC` was removed afterward so the demo dataset remained at 12 items.

### 4. Frontend Review and Improvement

**Objective**

Review the React components for state management, unnecessary re-renders, accessibility, responsive design and form handling while preserving the minimal visual design.

**How Code0 helped**

Code0 reviewed the React components and CSS without recommending extra state libraries or dependencies. It confirmed the existing `useMemo` filtering, `:focus-visible` outlines, labels, modal semantics and busy states were solid, and noted practical UX improvements: keeping cached rows visible during refresh/errors, preserving row position on update, adding column labels on narrow mobile layouts, trimming whitespace-only inputs before submit and checking dialog focus return on close. Screenshots: `docs/code0/4.0.png`–`4.1.png`.

**Independent verification**

Reviewed all React components and CSS, implemented minimal accessibility and state improvements (no cards, gradients, neon colours or new dependencies), and rebuilt with `npm run build` (`vite build` succeeded cleanly in `4.31s`).

**Outcome**

Memoized filtered/sorted lists with `useMemo` and skipped empty notice timers in `client/main.jsx`; added stable composite keys, `scope="col"`, `aria-label` on row actions and `aria-hidden="true"` on decorative icons in `client/Inventory.jsx`; added `autoFocus` and `aria-busy` in `client/Editor.jsx`; and added `:focus-visible` outlines in `client/style.css`.

### 5. Testing and Debugging

**Objective**

Identify missing edge cases in the existing automated test suite and implement two additional meaningful tests using `node:test`.

**How Code0 helped**

Code0 reviewed `test/api.test.js` and added two integration tests using the existing `node:test` harness without changing production code: (1) simultaneous creates with tags differing only by case/whitespace (`201`, `409`, 1 stored item), and (2) simultaneous returns for the same loan (`200`, `409`, cleared loan, 1 return event). It also noted remaining edge-case candidates (`null` JSON bodies, 12-char non-hex IDs, exact field-length boundaries and cross-item return loan IDs). Screenshots: `docs/code0/5.0.png`–`5.2.png`.

**Independent verification**

Verified both new tests alongside the previously added HTTP middleware error (`413`/`400`/`404`) and return edge-case tests by running `npm test` against local MongoDB 8.0 (`MONGOMS_SYSTEM_BINARY`).

**Outcome**

All **11 of 11** automated tests passed in `4.85s` (0 failed, 0 skipped).

## Scope and limitations

Relay is designed for a trusted local desk. It binds to loopback and has no accounts or permissions. Keep borrower data private and add authentication before exposing the service to a network. Changes from other browsers require a refresh. The small-inventory design loads all items and retains only the most recent 100 events per item. There is no asset editing, deletion, reservation calendar or automated reminder service.
