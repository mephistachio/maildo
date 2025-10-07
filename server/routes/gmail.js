import express from 'express';
import { google } from 'googleapis';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'tasks.json');

/**
 * Ensure the JSON data directory and tasks file exist.
 */
function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ columns: ['backlog', 'doing', 'done'], tasks: [] }, null, 2));
  }
}

/**
 * Read and parse the tasks store from disk.
 * @returns {{columns: string[], tasks: any[]}}
 */
function readStore() {
  ensureDataFile();
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

/**
 * Persist the tasks store to disk.
 * @param {{columns: string[], tasks: any[]}} store
 */
function writeStore(store) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

const router = express.Router();

const MOCK_ENABLED = String(process.env.MOCK_GMAIL || '') === '1';

/**
 * Build an OAuth2 client from session tokens if present.
 * @param {import('express').Request} req
 * @returns {import('googleapis').Auth.OAuth2Client|null}
 */
function getAuthFromSession(req) {
  const tokens = req.session?.tokens;
  if (!tokens) return null;
  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/auth/callback'
  );
  oauth2Client.setCredentials(tokens);
  return oauth2Client;
}

/**
 * List recent Gmail messages (mocked when MOCK_GMAIL=1).
 */
router.get('/messages', async (req, res) => {
  if (MOCK_ENABLED) {
    const messages = Array.from({ length: 5 }).map((_, i) => ({
      id: `mock-${i + 1}`,
      subject: `Mock subject ${i + 1}`,
      from: `Mock Sender ${i + 1} <mock${i + 1}@example.com>`,
      snippet: `I hope this email finds you well, unlike my last ${i + 1} unread ones .`
    }));
    return res.json({ messages });
  }
  const auth = getAuthFromSession(req);
  if (!auth) return res.status(401).json({ error: 'not_authenticated' });
  const gmail = google.gmail({ version: 'v1', auth });
  const { q, max = 10 } = req.query;
  const list = await gmail.users.messages.list({ userId: 'me', q: q || '', maxResults: Number(max) });
  const ids = (list.data.messages || []).map(m => m.id);
  const messages = [];
  for (const id of ids) {
    const msg = await gmail.users.messages.get({ userId: 'me', id, format: 'full' });
    const headers = msg.data.payload?.headers || [];
    const subject = headers.find(h => h.name.toLowerCase() === 'subject')?.value || '(no subject)';
    const from = headers.find(h => h.name.toLowerCase() === 'from')?.value || '';
    const snippet = msg.data.snippet || '';
    messages.push({ id, subject, from, snippet });
  }
  res.json({ messages });
});

/**
 * Decode Gmail API body part (base64url) into UTF-8 text.
 * @param {any} part
 * @returns {string}
 */
function decodeBody(part) {
  const data = part.body?.data || '';
  if (!data) return '';
  const str = Buffer.from(data.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  return str;
}

/**
 * Convert HTML to readable plain text by stripping tags and normalizing breaks.
 * @param {string} html
 * @returns {string}
 */
function stripHtml(html) {
  if (!html) return '';
  let text = String(html);
  text = text.replace(/<\/(p|div|br|li)>/gi, '\n');
  text = text.replace(/<style[\s\S]*?<\/style>/gi, '');
  text = text.replace(/<script[\s\S]*?<\/script>/gi, '');
  text = text.replace(/<[^>]+>/g, '');
  text = text.replace(/&nbsp;/g, ' ')
             .replace(/&amp;/g, '&')
             .replace(/&lt;/g, '<')
             .replace(/&gt;/g, '>')
             .replace(/&quot;/g, '"')
             .replace(/&#39;/g, "'");
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Recursively extract text content from Gmail message payload, preferring text/plain.
 * Falls back to HTML converted to text, then empty string.
 * @param {any} payload
 * @returns {string}
 */
function extractBodyFromPayload(payload) {
  if (!payload) return '';
  // direct text part
  if (payload.mimeType === 'text/plain') return decodeBody(payload);
  if (payload.mimeType === 'text/html') return stripHtml(decodeBody(payload));
  // multipart: try to find text/plain first
  const parts = Array.isArray(payload.parts) ? payload.parts : [];
  let plain = '';
  let html = '';
  for (const p of parts) {
    const t = extractBodyFromPayload(p);
    if (!t) continue;
    if (p.mimeType === 'text/plain' && !plain) plain = t;
    if (p.mimeType === 'text/html' && !html) html = t;
    if (plain && html) break;
  }
  return plain || html || '';
}

/**
 * Import a Gmail message as a backlog task by messageId.
 * - Uses mock body when MOCK_GMAIL=1 and id starts with 'mock-'
 * - Avoids duplicate tasks per Gmail messageId
 */
router.post('/import', async (req, res) => {
  const { messageId } = req.body || {};
  if (!messageId) return res.status(400).json({ error: 'messageId required' });
  let subject, from, bodyText;
  if (MOCK_ENABLED && String(messageId).startsWith('mock-')) {
    subject = `Imported ${messageId}`;
    from = `mock${messageId}@example.com`;
    bodyText = `I hope this email finds you floating peacefully above your unread messages. ${messageId}.\n\nTo Do Lu.`;
  } else {
    const auth = getAuthFromSession(req);
    if (!auth) return res.status(401).json({ error: 'not_authenticated' });
    const gmail = google.gmail({ version: 'v1', auth });
    const m = await gmail.users.messages.get({ userId: 'me', id: messageId, format: 'full' });
    const headers = m.data.payload?.headers || [];
    subject = headers.find(h => h.name.toLowerCase() === 'subject')?.value || '(no subject)';
    from = headers.find(h => h.name.toLowerCase() === 'from')?.value || '';
    const payload = m.data.payload || {};
    bodyText = extractBodyFromPayload(payload) || m.data.snippet || '';
  }

  const store = readStore();
  //To prevent duplicates by gmail messageId
  const existing = store.tasks.find(t => t?.meta?.gmail?.id === messageId);
  if (existing) {
    return res.json({ ...existing, existed: true });
  }
  const task = {
    id: uuidv4(),
    title: subject,
    description: bodyText || '',
    column: 'backlog',
    priority: 'medium',
    meta: { gmail: { id: messageId, from } }
  };
  store.tasks.push(task);
  writeStore(store);
  res.json(task);
});

export default router;


