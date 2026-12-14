import mongoose from 'mongoose';
import { connectDatabase } from '../server/db.js';
import { Ticket } from '../server/tickets.js';

const examples = [
  ['65a000000000000000000001', 'Ceiling light flickering', 'Science Block · Room 204', 'Electrical', 'High', 'Open', 'The light above the front row flickers when switched on.'],
  ['65a000000000000000000002', 'Projector loses signal', 'Main Auditorium', 'IT & equipment', 'High', 'In progress', 'The projector drops its HDMI signal during presentations.'],
  ['65a000000000000000000003', 'Leaking tap near the entrance', 'Central Library · Ground floor', 'Plumbing', 'Medium', 'Open', 'The tap keeps dripping when fully closed.'],
  ['65a000000000000000000004', 'Loose chair in study area', 'Central Library · Level 2', 'Facilities', 'Low', 'Resolved', 'The seat has been tightened and checked.'],
  ['65a000000000000000000005', 'Door closer needs adjustment', 'Design Studio · East entrance', 'Facilities', 'Medium', 'In progress', 'The door slams shut when released.'],
  ['65a000000000000000000006', 'Replace damaged outlet cover', 'Engineering Block · Lab 3', 'Electrical', 'Medium', 'Resolved', 'The damaged cover was removed and replaced.'],
  ['65a000000000000000000007', 'Water dispenser runs slowly', 'Student Commons · Level 1', 'Plumbing', 'Low', 'Open', 'The refill station takes over a minute to fill a bottle.'],
];

try {
  await connectDatabase();
  const day = 86_400_000;
  for (const [index, example] of examples.entries()) {
    const [_id, title, location, category, priority, status, description] = example;
    const createdAt = new Date(Date.now() - index * day);
    await Ticket.updateOne({ _id }, {
      $setOnInsert: { title, location, category, priority, status, description, createdAt, updatedAt: createdAt },
    }, { upsert: true, runValidators: true, timestamps: false });
  }
  console.log('Demo tickets seeded.');
} catch (error) {
  console.error('Could not seed CampusFix:', error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
