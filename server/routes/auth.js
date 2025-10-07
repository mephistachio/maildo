import express from 'express';
import { google } from 'googleapis';

const router = express.Router();

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/auth/callback'
);

function requireEnv(res) {
  const missing = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'].filter(k => !process.env[k]);
  if (missing.length) {
    res.status(500).json({ error: `Missing env: ${missing.join(', ')}` });
    return true;
  }
  return false;
}

router.get('/login', (req, res) => {
  if (requireEnv(res)) return;
  const scopes = [
    'https://www.googleapis.com/auth/gmail.readonly',
    'openid',
    'email',
    'profile'
  ];
  const url = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: scopes
  });
  res.redirect(url);
});

router.get('/callback', async (req, res) => {
  if (requireEnv(res)) return;
  const code = req.query.code;
  if (!code) return res.status(400).send('Missing code');
  const { tokens } = await oauth2Client.getToken(code);
  oauth2Client.setCredentials(tokens);

  // Basic user info via id_token (JWT); don't verify here to keep simple
  const user = { id: 'gmail-user', email: null };
  try {
    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const me = await oauth2.userinfo.get();
    user.id = me.data.id || user.id;
    user.email = me.data.email || null;
    user.name = me.data.name || null;
  } catch {}

  req.session.user = user;
  req.session.tokens = tokens;
  res.redirect('/');
});

router.get('/logout', (req, res) => {
  req.session = null;
  res.redirect('/');
});

export default router;


