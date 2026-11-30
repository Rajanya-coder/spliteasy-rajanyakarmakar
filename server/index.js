import express from 'express';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calculateSummary, parseAmountCents } from './ledger.js';

const app = express();
const port = process.env.PORT || 3000;
const directory = path.dirname(fileURLToPath(import.meta.url));

app.use(express.json({ limit: '10kb' }));
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' }
}));

const memberSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 40 },
  normalizedName: { type: String, required: true, unique: true }
}, { timestamps: true });

const expenseSchema = new mongoose.Schema({
  description: { type: String, required: true, trim: true, maxlength: 100 },
  amountCents: { type: Number, required: true, min: 1 },
  paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true },
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true }]
}, { timestamps: true });

const Member = mongoose.model('Member', memberSchema);
const Expense = mongoose.model('Expense', expenseSchema);

app.get('/api/members', async (_request, response) => {
  const members = await Member.find().sort({ createdAt: 1 }).lean();
  response.json(members.map(({ _id, name }) => ({ id: String(_id), name })));
});

app.post('/api/members', async (request, response) => {
  const name = typeof request.body?.name === 'string' ? request.body.name.trim() : '';
  if (!name || name.length > 40) {
    return response.status(400).json({ error: 'Enter a name between 1 and 40 characters.' });
  }

  const normalizedName = name.toLowerCase();
  const existing = await Member.findOne({ normalizedName });
  if (existing) {
    return response.status(409).json({ error: 'That person is already in your circle.' });
  }

  let member;
  try {
    member = await Member.create({ name, normalizedName });
  } catch (error) {
    if (error.code === 11000) {
      return response.status(409).json({ error: 'That person is already in your circle.' });
    }
    throw error;
  }
  return response.status(201).json({ id: String(member._id), name: member.name });
});

app.get('/api/expenses', async (_request, response) => {
  const expenses = await Expense.find().sort({ createdAt: -1 })
    .populate('paidBy', 'name')
    .populate('participants', 'name')
    .lean();
  response.json(expenses.map((expense) => ({
    id: String(expense._id),
    description: expense.description,
    amountCents: expense.amountCents,
    paidBy: { id: String(expense.paidBy._id), name: expense.paidBy.name },
    participants: expense.participants.map((member) => ({
      id: String(member._id),
      name: member.name
    })),
    createdAt: expense.createdAt
  })));
});

app.post('/api/expenses', async (request, response) => {
  const description = typeof request.body?.description === 'string'
    ? request.body.description.trim()
    : '';
  const paidBy = request.body?.paidBy;
  const participantIds = request.body?.participants;

  if (!description || description.length > 100) {
    return response.status(400).json({ error: 'Enter a description between 1 and 100 characters.' });
  }
  let amountCents;
  try {
    amountCents = parseAmountCents(request.body?.amount);
  } catch (validationError) {
    return response.status(400).json({ error: validationError.message });
  }
  if (typeof paidBy !== 'string' || !mongoose.isValidObjectId(paidBy)
    || !Array.isArray(participantIds) || participantIds.length === 0
    || participantIds.length > 100
    || participantIds.some((id) => typeof id !== 'string' || !mongoose.isValidObjectId(id))) {
    return response.status(400).json({ error: 'Choose a payer and at least one participant.' });
  }

  const uniqueParticipantIds = [...new Set(participantIds)];
  if (uniqueParticipantIds.length !== participantIds.length) {
    return response.status(400).json({ error: 'Participants must be unique.' });
  }

  const referencedIds = [...new Set([...uniqueParticipantIds, paidBy])];
  const memberCount = await Member.countDocuments({ _id: { $in: referencedIds } });
  if (memberCount !== referencedIds.length) {
    return response.status(400).json({ error: 'One or more selected people are no longer available.' });
  }

  const expense = await Expense.create({
    description,
    amountCents,
    paidBy,
    participants: uniqueParticipantIds
  });
  return response.status(201).json({ id: String(expense._id) });
});

app.get('/api/summary', async (_request, response) => {
  const [storedMembers, storedExpenses] = await Promise.all([
    Member.find().sort({ createdAt: 1 }).lean(),
    Expense.find().lean()
  ]);
  const members = storedMembers.map((member) => ({
    id: String(member._id),
    name: member.name
  }));
  const expenses = storedExpenses.map((expense) => ({
    amountCents: expense.amountCents,
    paidById: String(expense.paidBy),
    participantIds: expense.participants.map(String)
  }));
  response.json(calculateSummary(members, expenses));
});

app.use('/api', (_request, response) => {
  response.status(404).json({ error: 'API route not found.' });
});

app.use(express.static(path.resolve(directory, '../dist')));
app.get('/{*path}', (_request, response) => {
  response.sendFile(path.resolve(directory, '../dist/index.html'), (error) => {
    if (error) response.status(404).send('Build the frontend with npm run build first.');
  });
});

app.use((error, _request, response, _next) => {
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500
    ? error.status
    : 500;
  if (status === 500) console.error(error);
  response.status(status).json({
    error: status === 400 && error.type === 'entity.parse.failed'
      ? 'Request body must be valid JSON.'
      : 'Something went wrong. Please try again.'
  });
});

try {
  if (!process.env.MONGODB_URI) {
    throw new Error('Set MONGODB_URI before starting SplitEasy.');
  }
  await mongoose.connect(process.env.MONGODB_URI);
  app.listen(port, () => console.log(`SplitEasy API listening on port ${port}`));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
