import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
import { createApp } from '../server/app.js';
import { connectDatabase } from '../server/db.js';
import { Account, hashPassword } from '../server/accounts.js';
import { LoginAttempt } from '../server/login-limits.js';
import { Session } from '../server/sessions.js';
import { Ticket } from '../server/tickets.js';

const valid = {
  title: 'Library door sticks',
  location: 'Central Library',
  category: 'Facilities',
  priority: 'Medium',
  description: 'The west entrance is hard to open.',
};

let server;
let base;
let adminCookie;
const adminEmail = 'admin@example.test';
const staffEmail = 'staff@example.test';
const password = 'local test credential only';
const databaseName = `campusfix_test_${randomUUID().replaceAll('-', '')}`;

before(async () => {
  await connectDatabase({ dbName: databaseName });
  await Promise.all([Account.init(), LoginAttempt.init(), Session.init()]);
  const passwordHash = await hashPassword(password);
  await Account.create([
    { email: adminEmail, role: 'admin', passwordHash },
    { email: staffEmail, role: 'staff', passwordHash },
  ]);
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api`;
  const login = await auth('login', { email: adminEmail, password });
  assert.equal(login.status, 200);
  adminCookie = cookieFrom(login);
});

after(async () => {
  try {
    if (server?.listening) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    if (mongoose.connection.name === databaseName) await mongoose.connection.dropDatabase();
  } finally {
    await mongoose.disconnect();
  }
});

function cookieFrom(response) {
  return response.headers.get('set-cookie')?.split(';')[0];
}

function auth(path, body, cookie, extraHeaders = {}) {
  return fetch(`${base}/auth/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(cookie && { Cookie: cookie }),
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...extraHeaders,
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
}

function request(path = '', method = 'GET', body, cookie = adminCookie) {
  return fetch(`${base}/tickets${path}`, {
    method,
    headers: {
      ...(cookie && { Cookie: cookie }),
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
}

test('creates, lists, updates, and deletes a request in MongoDB', async () => {
  const create = await request('', 'POST', { ...valid, title: '  Library door sticks  ' });
  assert.equal(create.status, 201);
  const { ticket } = await create.json();
  assert.equal(ticket.title, valid.title);
  assert.equal(ticket.status, 'Open');
  assert.equal((await Ticket.findById(ticket._id)).description, valid.description);

  const list = await request();
  assert.equal(list.status, 200);
  assert.equal(list.headers.get('cache-control'), 'no-store');
  assert.deepEqual((await list.json()).tickets.map(row => row._id), [ticket._id]);

  for (const status of ['In progress', 'Resolved', 'Open']) {
    const update = await request(`/${ticket._id}`, 'PATCH', { status, priority: 'High' });
    assert.equal(update.status, 200);
    const { ticket: updated } = await update.json();
    assert.equal(updated.status, status);
    assert.equal(updated.location, valid.location);
    assert.equal((await Ticket.findById(ticket._id)).priority, 'High');
  }

  const removal = await request(`/${ticket._id}`, 'DELETE');
  assert.equal(removal.status, 204);
  assert.equal(await removal.text(), '');
  assert.equal(await Ticket.findById(ticket._id), null);
  assert.equal((await request(`/${ticket._id}`, 'DELETE')).status, 404);
});

test('returns per-field errors and leaves the collection unchanged', async () => {
  const response = await request('', 'POST', {
    ...valid, title: '  ', priority: 'Critical', description: 'x'.repeat(1001),
  });
  assert.equal(response.status, 400);
  assert.deepEqual(Object.keys((await response.json()).fields).sort(), ['description', 'priority', 'title']);
  assert.equal((await request('', 'POST', { ...valid, reporter: 'Example' })).status, 400);
  assert.equal(await Ticket.countDocuments(), 0);
});

test('rejects a title below the minimum length after trimming', async () => {
  const count = await Ticket.countDocuments();
  const response = await request('', 'POST', { ...valid, title: ' AB ' });
  assert.equal(response.status, 400);
  assert.deepEqual((await response.json()).fields, { title: 'Enter 3–100 characters.' });
  assert.equal(await Ticket.countDocuments(), count);
});

test('distinguishes invalid IDs, missing tickets, and empty updates', async () => {
  assert.equal((await request('/invalid', 'PATCH', { status: 'Resolved' })).status, 400);
  const missing = `/${new mongoose.Types.ObjectId()}`;
  assert.equal((await request(missing, 'PATCH', {})).status, 400);
  assert.equal((await request(missing, 'PATCH', { status: 'Resolved' })).status, 404);
});

test('rejects malformed JSON, limits payload size, and reports missing API routes', async () => {
  const malformed = await fetch(`${base}/tickets`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"title":',
  });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).message, 'Invalid JSON body.');
  assert.equal((await request('', 'POST', { description: 'x'.repeat(17000) })).status, 413);
  assert.equal((await fetch(`${base}/missing`)).status, 404);
  const health = await fetch(`${base}/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ready' });
});

test('requires authentication and applies live role permissions to ticket deletion', async () => {
  assert.equal((await request('', 'GET', undefined, '')).status, 401);
  assert.equal((await request('', 'POST', valid, '')).status, 401);
  const signedIn = await auth('login', { email: staffEmail.toUpperCase(), password });
  assert.equal(signedIn.status, 200);
  assert.deepEqual(await signedIn.json(), { user: { email: staffEmail, role: 'staff' } });
  const staffCookie = cookieFrom(signedIn);
  const created = await request('', 'POST', valid, staffCookie);
  assert.equal(created.status, 201);
  const { ticket } = await created.json();
  assert.equal((await request(`/${ticket._id}`, 'PATCH', { status: 'Resolved' }, staffCookie)).status, 200);
  assert.equal((await request(`/${ticket._id}`, 'DELETE', undefined, staffCookie)).status, 403);
  assert.ok(await Ticket.exists({ _id: ticket._id }));
  await Account.updateOne({ email: staffEmail }, { role: 'admin' });
  try {
    assert.equal((await request(`/${ticket._id}`, 'DELETE', undefined, staffCookie)).status, 204);
  } finally {
    await Account.updateOne({ email: staffEmail }, { role: 'staff' });
  }
});

test('rotates session IDs, revokes on logout, and rejects idle and absolute expiry', async () => {
  const first = await auth('login', { email: staffEmail, password });
  assert.match(first.headers.get('set-cookie'), /HttpOnly/);
  assert.match(first.headers.get('set-cookie'), /SameSite=Strict/);
  const original = cookieFrom(first);
  const second = await auth('login', { email: staffEmail, password }, original);
  const rotated = cookieFrom(second);
  assert.notEqual(original, rotated);
  assert.equal((await auth('session', undefined, original)).status, 401);
  const sessionId = createHash('sha256').update(rotated.split('=')[1]).digest('hex');
  const nearExpiry = new Date(Date.now() + 60_000);
  await Session.updateOne({ _id: sessionId }, { expiresAt: nearExpiry });
  assert.equal((await auth('session', undefined, rotated)).status, 200);
  assert.equal((await Session.findById(sessionId)).expiresAt.getTime(), nearExpiry.getTime());
  assert.equal((await request('', 'GET', undefined, rotated)).status, 200);
  const active = await Session.findById(sessionId);
  assert.ok(active.expiresAt > nearExpiry);
  assert.ok(active.expiresAt <= active.absoluteExpiry);
  const logout = await auth('logout', {}, rotated);
  assert.equal(logout.status, 204);
  assert.equal(cookieFrom(logout), `${rotated.split('=')[0]}=`);
  const clearedCookie = logout.headers.get('set-cookie');
  assert.match(clearedCookie, /; Path=\/(?:;|$)/i);
  const expiry = /; Expires=([^;]+)/i.exec(clearedCookie)?.[1];
  assert.ok(Date.parse(expiry) < Date.now(), 'Logout expires the session cookie');
  assert.equal((await auth('session', undefined, rotated)).status, 401);

  const staff = await Account.findOne({ email: staffEmail });
  await Session.deleteMany({ accountId: staff._id });
  const idle = cookieFrom(await auth('login', { email: staffEmail, password }));
  await Session.updateOne({ accountId: staff._id }, { expiresAt: new Date(Date.now() - 1) });
  assert.equal((await auth('session', undefined, idle)).status, 401);

  const absolute = cookieFrom(await auth('login', { email: staffEmail, password }));
  await Session.updateMany({ accountId: staff._id }, { absoluteExpiry: new Date(Date.now() - 1) });
  assert.equal((await request('', 'GET', undefined, absolute)).status, 401);
});

test('rejects cross-origin sign-in and sign-out requests', async () => {
  const headers = { Origin: 'https://another.example' };
  assert.equal((await auth('login', { email: adminEmail, password }, undefined, headers)).status, 403);
  assert.equal((await auth('logout', {}, adminCookie, headers)).status, 403);
  assert.equal((await auth('session', undefined, adminCookie)).status, 200);
});

test('uses generic credential errors and enforces both rate limits', async () => {
  await LoginAttempt.deleteMany({});
  const email = 'unknown@example.test';
  const missing = await auth('login', { email, password });
  const wrong = await auth('login', { email: staffEmail, password: 'incorrect' });
  assert.equal(missing.status, 401);
  assert.equal(wrong.status, 401);
  assert.deepEqual(await missing.json(), await wrong.json());

  const attempts = await Promise.all(Array.from({ length: 8 }, () => auth('login', { email, password: '' })));
  assert.equal(attempts.filter(response => response.status === 400).length, 7);
  const blocked = attempts.find(response => response.status === 429);
  assert.ok(blocked);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  assert.equal((await auth('login', { email: staffEmail, password })).status, 200);

  for (let count = 0; count < 14; count++) {
    assert.equal((await auth('login', {})).status, 400);
  }
  assert.equal((await auth('login', { email: adminEmail, password })).status, 429);
});
