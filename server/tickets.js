import { Router } from 'express';
import mongoose from 'mongoose';
import { requireAdmin } from './auth.js';

import { categories, priorities, statuses } from '../shared/ticket-options.js';

const fields = {
  title: { min: 3, max: 100 },
  location: { min: 2, max: 80 },
  description: { min: 0, max: 1000 },
  category: { values: categories },
  priority: { values: priorities },
  status: { values: statuses },
};

const schema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, minlength: 3, maxlength: 100 },
  location: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  description: { type: String, trim: true, maxlength: 1000, default: '' },
  category: { type: String, required: true, enum: categories },
  priority: { type: String, required: true, enum: priorities },
  status: { type: String, required: true, enum: statuses, default: 'Open' },
}, { timestamps: true, versionKey: false });

schema.index({ createdAt: -1, _id: -1 });
export const Ticket = mongoose.model('Ticket', schema);

function invalid(ticketFields, message = 'Check the ticket fields and try again.') {
  return Object.assign(new Error(message), { status: 400, fields: ticketFields });
}

function validate(body, partial) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.keys(body).length) {
    throw invalid({}, 'Provide a JSON object with at least one ticket field.');
  }

  const errors = {};
  const ticket = {};
  for (const key of Object.keys(body)) {
    if (!Object.hasOwn(fields, key)) throw invalid({}, `Unknown ticket field: ${key}.`);
  }
  for (const [key, rule] of Object.entries(fields)) {
    if (!Object.hasOwn(body, key) && (partial || ['description', 'status'].includes(key))) continue;
    const value = typeof body[key] === 'string' ? body[key].trim() : null;
    if (rule.values) {
      if (!rule.values.includes(value)) errors[key] = `Choose one of: ${rule.values.join(', ')}.`;
    } else if (value === null || value.length < rule.min || value.length > rule.max) {
      errors[key] = rule.min ? `Enter ${rule.min}–${rule.max} characters.` : `Use at most ${rule.max} characters.`;
    }
    if (!errors[key]) ticket[key] = value;
  }
  if (Object.keys(errors).length) throw invalid(errors);
  return ticket;
}

export const tickets = Router();

tickets.get('/', async (_req, res) => {
  const items = await Ticket.find().sort({ createdAt: -1, _id: -1 }).lean();
  res.json({ tickets: items });
});

tickets.post('/', async (req, res) => {
  const ticket = await Ticket.create(validate(req.body, false));
  res.status(201).json({ ticket });
});

tickets.param('id', (_req, _res, next, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) return next(invalid({}, 'Invalid ticket ID.'));
  next();
});

tickets.patch('/:id', async (req, res) => {
  const updates = validate(req.body, true);
  const ticket = await Ticket.findByIdAndUpdate(req.params.id, { $set: updates }, {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!ticket) return res.status(404).json({ message: 'Ticket not found.' });
  res.json({ ticket });
});

tickets.delete('/:id', requireAdmin, async (req, res) => {
  const ticket = await Ticket.findByIdAndDelete(req.params.id);
  if (!ticket) return res.status(404).json({ message: 'Ticket not found.' });
  res.sendStatus(204);
});
