# CampusFix

CampusFix is a maintenance desk for campus facilities teams. It gives staff one place to report broken equipment, record where the problem is, and see which jobs still need attention.

![CampusFix dashboard with the request summary, search filters, and seeded requests](docs/dashboard.png)

## Features and workflow

1. Select **New request** and add the issue title, location, category, and priority. Add a description if it helps the maintenance team.
2. Find work using the status counters, status and priority filters, or keyword search across titles, locations, and categories.
3. Open a request using its arrow button. Edit its details or change the status to **Open**, **In progress**, or **Resolved**. A resolved request can be reopened.
4. Delete entries from the edit dialog after confirming the action.

![CampusFix request editor showing an in-progress ticket](docs/edit-request.png)

## Stack and architecture

CampusFix uses **MongoDB, Express, React, and Node.js**. Mongoose maps tickets to MongoDB, and Vite builds and serves the React client during development.

```mermaid
flowchart LR
    UI["React dashboard and request dialogs"] -->|JSON over HTTP| API["Express ticket routes"]
    API -->|Mongoose model| DB[("MongoDB")]
```

- `client/src/` contains the dashboard, request dialog, API client, and styles.
- `server/` contains the Express app, request validation, Mongoose model, and database connection.
- `shared/` contains the allowed categories, priorities, and statuses.
- `tests/` contains integration tests using the real Express app and MongoDB.
- `scripts/seed.js` adds fictional demo requests. Rerunning it preserves existing edits and restores any missing demo entries.

A ticket stores its title, location, optional description, category, priority, status, and timestamps. The server validates incoming fields before database writes. Updates and deletes use atomic operations on individual documents. The React client updates the dashboard after the API confirms the change.

## Setup and run

Requirements: Node.js 22.12 or newer, npm, and a running MongoDB instance. Local MongoDB or Atlas can be used. With Docker, a local instance can be started using:

```sh
docker run --rm --name campusfix-mongo -p 127.0.0.1:27017:27017 mongo:8
```

From the project root:

```sh
npm ci
cp .env.example .env
npm run seed
npm run dev
```

Open **http://127.0.0.1:5173**. Seeding is optional. `MONGODB_URI` defaults to `mongodb://127.0.0.1:27017/campusfix` and can be set in `.env`. The Express API listens on port 4100 by default, and Vite proxies requests to it.

To run the built application:

```sh
npm run build
npm start
```

Open **http://127.0.0.1:4100** unless you configured a different `PORT`.

## API

| Method | Path | Result |
| --- | --- | --- |
| GET | `/api/tickets` | `200` with `{ tickets }`, newest first |
| POST | `/api/tickets` | `201` with `{ ticket }`. Requires title, location, category, and priority |
| PATCH | `/api/tickets/:id` | `200` with `{ ticket }`. Accepts one or more editable fields |
| DELETE | `/api/tickets/:id` | `204` after deletion |

Validation errors return `400` with `{ message, fields }` where field-specific errors apply. A valid ID that no longer exists returns `404`.

## Tests

With MongoDB running, execute `npm test`. The suite starts Express on an ephemeral port and creates a uniquely named test database, which it drops during teardown. The MongoDB user needs permission to write to that database and drop it. A local MongoDB instance is suitable for tests when an Atlas user is restricted to the application database.

The integration tests cover creating, listing, editing, reopening, and deleting tickets. They also check persisted values, invalid fields, malformed JSON, payload limits, missing IDs, and unknown routes.

A Chrome browser check also verified creating a request, finding it after reload, filtering by location and priority, resolving it, cancelling and confirming deletion, and opening the edit dialog at a 390 px viewport.

## Known limitations

CampusFix is a local, shared workspace demo. It has no accounts, permissions, attachments, or audit history. Search and filters run in the browser over the complete request list, which is suitable for a small desk. Concurrent edits to the same field use the last saved value.

## AI development experience

Codex assisted with the initial implementation and verification. The [CodeZero VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) was installed. The assessment's CodeZero activity record is pending actual CodeZero sessions and independent verification.
