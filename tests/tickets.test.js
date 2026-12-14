import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
import { createApp } from '../server/app.js';
import { connectDatabase } from '../server/db.js';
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
const databaseName = `campusfix_test_${randomUUID().replaceAll('-', '')}`;

before(async () => {
  await connectDatabase({ dbName: databaseName });
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  try {
    if (server?.listening) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    if (mongoose.connection.name === databaseName) await mongoose.connection.dropDatabase();
  } finally {
    await mongoose.disconnect();
  }
});

function request(path = '', method = 'GET', body) {
  return fetch(`${base}/tickets${path}`, {
    method,
    ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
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
});
