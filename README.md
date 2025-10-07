Maildo



```bash
cd server
copy env.example .env
node index.js
```

Open http://localhost:3000

Environment variables (server/.env):
- PORT=3000
- SESSION_SECRET=dev
- MOCK_GMAIL=1 (0 if you need to connect to gmail)
- GOOGLE_REDIRECT_URI=http://localhost:3000/auth/callback

