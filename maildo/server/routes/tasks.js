import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'tasks.json');

/** Ensure the JSON data directory and tasks file exist. */
function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ columns: ['backlog', 'doing', 'done'], tasks: [] }, null, 2));
  }
}

/** Read and parse the tasks store from disk. */
function readStore() {
  ensureDataFile();
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

/** Persist the tasks store to disk. */
function writeStore(store) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

const router = express.Router();

/** Return full board state: columns and all tasks. */
router.get('/', (req, res) => {
  const store = readStore();
  res.json(store);
});

const ALLOWED_PRIORITIES = ['low','medium','high'];

/** Create a new task in the board. */
router.post('/', (req, res) => {
  const { title, description, note = '', column = 'backlog', priority = 'medium', meta } = req.body || {};
  if (!title || !String(title).trim()) return res.status(400).json({ error: 'title required' });
  if (!description || !String(description).trim()) return res.status(400).json({ error: 'description required' });
  if (String(note).length > 500) return res.status(400).json({ error: 'note too long (max 500)' });
  if (!ALLOWED_PRIORITIES.includes(String(priority))) return res.status(400).json({ error: 'invalid priority' });
  const store = readStore();
  const task = { id: uuidv4(), title, description: description || '', note: note || '', column, priority, meta: meta || {} };
  store.tasks.push(task);
  writeStore(store);
  res.json(task);
});

/** Update an existing task by id. */
router.put('/:id', (req, res) => {
  const { id } = req.params;
  const { title, description, note, column, priority, meta } = req.body || {};
  const store = readStore();
  const idx = store.tasks.findIndex(t => t.id === id);
  if (idx === -1) return res.status(404).json({ error: 'not found' });
  const updated = { ...store.tasks[idx] };
  if (title !== undefined) {
    if (!String(title).trim()) return res.status(400).json({ error: 'title required' });
    updated.title = title;
  }
  if (description !== undefined) {
    if (!String(description).trim()) return res.status(400).json({ error: 'description required' });
    updated.description = description;
  }
  if (note !== undefined) {
    if (String(note).length > 500) return res.status(400).json({ error: 'note too long (max 500)' });
    updated.note = note;
  }
  if (column !== undefined) updated.column = column;
  if (priority !== undefined) {
    if (!ALLOWED_PRIORITIES.includes(String(priority))) return res.status(400).json({ error: 'invalid priority' });
    updated.priority = priority;
  }
  if (meta !== undefined) updated.meta = meta;
  store.tasks[idx] = updated;
  writeStore(store);
  res.json(updated);
});

/** Delete a task by id. */
router.delete('/:id', (req, res) => {
  const { id } = req.params;
  const store = readStore();
  const before = store.tasks.length;
  store.tasks = store.tasks.filter(t => t.id !== id);
  if (store.tasks.length === before) return res.status(404).json({ error: 'not found' });
  writeStore(store);
  res.json({ ok: true });
});

export default router;


