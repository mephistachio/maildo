import request from 'supertest';
import express from 'express';
import authRouter from '../routes/auth.js';

describe('Auth API', () => {
  let app;
  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/auth', authRouter);
  });

  it('GET /auth/health returns ok', async () => {
    const res = await request(app).get('/auth/health');
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('ok');
  });
});
