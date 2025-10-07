import request from 'supertest';
import express from 'express';
import gmailRouter from '../routes/gmail.js';

describe('Gmail API', () => {
  let app;
  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/gmail', gmailRouter);
  });

  it('GET /api/gmail/health returns ok', async () => {
    const res = await request(app).get('/api/gmail/health');
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('ok');
  });
});
