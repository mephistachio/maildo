import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import cookieSession from 'cookie-session';
import path from 'path';
import { fileURLToPath } from 'url';

import authRouter from './routes/auth.js';
import tasksRouter from './routes/tasks.js';
import gmailRouter from './routes/gmail.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(cors({
  origin: true,
  credentials: true
}));

app.use(bodyParser.json({ limit: '1mb' }));
app.use(cookieSession({
  name: 'session',
  secret: process.env.SESSION_SECRET || 'dev_session_secret',
  httpOnly: true,
  sameSite: 'lax',
}));

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => {
  const me = req.session?.user || null;
  res.json({ user: me });
});

app.post('/api/logout', (req, res) => {
  req.session = null;
  res.json({ ok: true });
});

app.use('/auth', authRouter);
app.use('/api/tasks', tasksRouter);
app.use('/api/gmail', gmailRouter);

// Serve static client (no build step needed)
app.use(express.static(path.join(__dirname, '..', 'client')));

const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`Server listening on http://localhost:${port}`);
});


