# CampusFix

CampusFix is a maintenance desk for campus facilities teams. It gives staff one place to report broken equipment, record where the problem is, and see which jobs still need attention.

![CampusFix dashboard with the request summary, search filters, and seeded requests](docs/dashboard.png)

## Features and workflow

1. Select **New request** and add the issue title, location, category, and priority. Add a description if it helps the maintenance team.
2. Find work using the status counters, status and priority filters, or keyword search across titles, locations, and categories.
3. Open a request using its arrow button. Edit its details or change the status to **Open**, **In progress**, or **Resolved**. A resolved request can be reopened.
4. Administrators can delete entries from the edit dialog after confirming the action.

![CampusFix request editor showing an in-progress ticket](docs/edit-request.png)

## Stack and architecture

CampusFix uses **MongoDB, Express, React, and Node.js**. Mongoose maps tickets to MongoDB, and Vite builds and serves the React client during development.

```mermaid
flowchart LR
    UI["React dashboard and request dialogs"] -->|JSON over HTTP| API["Express ticket routes"]
    API -->|Mongoose model| DB[("MongoDB")]
```

- `client/src/` contains the dashboard, request dialog, API client, and styles.
- `server/` contains the Express app, account and session logic, login rate limiting, ticket validation, and MongoDB models.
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
```

Provision a local administrator account. The prompt keeps the password out of command history, and the subshell clears the environment variable when setup finishes.

```sh
(
  printf 'Choose a password (15–128 characters): '
  IFS= read -rs CAMPUSFIX_PASSWORD
  printf '\n'
  export CAMPUSFIX_PASSWORD
  npm run user:create -- admin@example.test admin
)
npm run dev
```

Use the email and password you chose on the sign-in screen. To create a staff account, repeat the provisioning command with a different email and the `staff` role.

![CampusFix sign-in form](docs/sign-in.png)

Open **http://127.0.0.1:5173**. Seeding is optional. `MONGODB_URI` defaults to `mongodb://127.0.0.1:27017/campusfix` and can be set in `.env`. The Express API listens on port 4100 by default, and Vite proxies requests to it.

To run the built application:

```sh
npm run build
npm start
```

Open **http://127.0.0.1:4100** unless you configured a different `PORT`.

## Authentication and authorization

| Role | Permissions |
| --- | --- |
| Staff | List, create, and edit requests, including changing status |
| Administrator | All staff permissions plus deletion |

Passwords are stored as salted scrypt hashes. On sign-in the server issues a fresh random session token in an HttpOnly, SameSite=Strict cookie and stores only its hash in MongoDB. Sessions expire after 30 minutes without ticket API activity or after eight hours total. Signing out revokes the current session in MongoDB. The API loads the account's current role on each authenticated request. [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) · [OWASP session management guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)

Login requests use two MongoDB-backed fixed-window limits: 25 attempts per IP and eight per normalized email in each 15-minute window. A throttled request returns `429` and `Retry-After` in seconds. State-changing requests carrying a mismatched browser origin are rejected.

For production, set `NODE_ENV=production` and `APP_ORIGIN` to the public HTTPS origin. Express listens on loopback by default behind the TLS reverse proxy and uses a Secure, host-only cookie. Set `TRUST_PROXY` to the exact trusted proxy addresses when Express is reachable exclusively through those proxies so the per-IP limiter can identify the client. The trusted proxy must overwrite forwarded headers. Leave `APP_ORIGIN` and `TRUST_PROXY` unset for the local HTTP setup.

## Deploy on Render

Create a Render Blueprint from this repository and provide the MongoDB Atlas connection string as the secret `MONGODB_URI`. Specify the database name in the URI and allow the web service's outbound IP ranges in Atlas. The Blueprint builds React, serves it from Express, and uses `/api/health` as the readiness check. CampusFix uses Render's HTTPS URL as the cookie origin unless you set `APP_ORIGIN` explicitly for a custom domain. [Render Blueprints](https://render.com/docs/blueprint-spec) · [Atlas connection setup](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/)

Run `npm run user:create` from a trusted machine with network access to the Atlas database, using the account setup steps above and the deployment's `MONGODB_URI`. To load sample tickets into a demo database, run `npm run seed` against the same database. Keep the MongoDB URI and account passwords out of GitHub. [Render outbound IP ranges](https://render.com/docs/outbound-ip-addresses)

## API

| Method | Path | Result |
| --- | --- | --- |
| POST | `/api/auth/login` | `200` with `{ user }` and a session cookie. Accepts email and password |
| GET | `/api/auth/session` | `200` with the signed-in `{ user }`, or `401` |
| POST | `/api/auth/logout` | `204` and revocation of the current session |
| GET | `/api/tickets` | `200` with `{ tickets }`, newest first |
| POST | `/api/tickets` | `201` with `{ ticket }`. Requires title, location, category, and priority |
| PATCH | `/api/tickets/:id` | `200` with `{ ticket }`. Accepts one or more editable fields |
| DELETE | `/api/tickets/:id` | `204` after deletion. Administrator only |

Validation errors return `400` with `{ message, fields }` where field-specific errors apply. A valid ID that no longer exists returns `404`.

## Tests

With MongoDB running, execute `npm test`. The suite starts Express on an ephemeral port and creates a uniquely named test database, which it drops during teardown. Tests also check roles, session rotation and expiry, logout, origin validation, and login rate limits. The MongoDB user needs permission to write to that database and drop it. A local MongoDB instance is suitable for tests when an Atlas user is restricted to the application database.

The integration tests cover creating, listing, editing, reopening, and deleting tickets. They also check persisted values, invalid fields, malformed JSON, payload limits, missing IDs, and unknown routes.

A Chrome browser check also verified incorrect credentials, session persistence on reload, sign-out, and the staff and administrator controls. It covered creating a request, filtering by location and priority, resolving it, cancelling and confirming deletion, and opening the edit dialog at a 390 px viewport.

## Known limitations

CampusFix is a single shared workspace. Accounts are provisioned by the operator through the CLI. Self-registration, password reset, MFA, attachments, and audit history are outside the demo scope. Search and filters run in the browser over the complete request list, which is suitable for a small desk. Concurrent edits to the same field use the last saved value.

## AI development experience

Codex assisted with the initial implementation. Three reviews in the [CodeZero VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) identified gaps in validation coverage, logout testing, and keyboard behavior. Each finding was checked separately against the implementation and exercised in MongoDB integration tests or Chrome.

1. **Trace ticket creation.** CodeZero traced `POST /api/tickets` from the React form through Express validation to Mongoose. It suggested submitting `" AB "` because its raw length passes the form's minimum, but trimming leaves only two characters. The integration test verified the `400` response, the title-specific error, and the unchanged MongoDB document count. The passing test now covers the boundary. [Integration test](tests/tickets.test.js)
2. **Review session and authorization tests.** CodeZero found that the logout test checked server-side revocation but did not check whether the browser was instructed to clear its cookie. The integration test verified that the logout response clears the same cookie on `Path=/` with an expiration in the past. The test still verifies that reusing the revoked token returns `401`. [Integration test](tests/tickets.test.js)
3. **Review dialog keyboard behavior.** CodeZero flagged that React could attempt to focus Issue title before the native dialog opened. Chrome reproduced the issue when the Edit button was activated with Enter. The dialog now focuses Issue title after `showModal()`. A second Chrome run verified that focus lands on the input and that Escape closes the dialog and returns focus to the same Edit button. [Dialog implementation](client/src/TicketDialog.jsx)
