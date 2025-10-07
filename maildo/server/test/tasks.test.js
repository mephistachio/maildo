import request from 'supertest';
import express from 'express';
import tasksRouter from '../routes/tasks.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_FILE = path.join(__dirname, '../data/tasks.json');

function resetDataFile() {
  fs.writeFileSync(DATA_FILE, JSON.stringify({ columns: ['backlog', 'doing', 'done'], tasks: [] }, null, 2));
}

describe('Tasks API', () => {
  let app;
  beforeEach(() => {
    resetDataFile();
    app = express();
    app.use(express.json());
    app.use('/api/tasks', tasksRouter);
  });

  it('GET /api/tasks returns board state', async () => {
    const res = await request(app).get('/api/tasks');
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('columns');
    expect(res.body).toHaveProperty('tasks');
    expect(Array.isArray(res.body.tasks)).toBe(true);
  });

  it('POST /api/tasks creates a new task', async () => {
    const newTask = { title: 'Test', description: 'Test desc', priority: 'high' };
    const res = await request(app).post('/api/tasks').send(newTask);
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('id');
    expect(res.body.title).toBe(newTask.title);
    expect(res.body.description).toBe(newTask.description);
    expect(res.body.priority).toBe(newTask.priority);
  });

  it('PUT /api/tasks/:id updates a task', async () => {
    const newTask = { title: 'Test', description: 'Test desc', priority: 'high' };
    const createRes = await request(app).post('/api/tasks').send(newTask);
    const id = createRes.body.id;
    const updateRes = await request(app).put(`/api/tasks/${id}`).send({ title: 'Updated' });
    expect(updateRes.statusCode).toBe(200);
    expect(updateRes.body.title).toBe('Updated');
  });

  it('DELETE /api/tasks/:id deletes a task', async () => {
    const newTask = { title: 'Test', description: 'Test desc', priority: 'high' };
    const createRes = await request(app).post('/api/tasks').send(newTask);
    const id = createRes.body.id;
    const deleteRes = await request(app).delete(`/api/tasks/${id}`);
    expect(deleteRes.statusCode).toBe(200);
    expect(deleteRes.body.ok).toBe(true);
  });

  it('POST /api/tasks fails with missing title', async () => {
    const res = await request(app).post('/api/tasks').send({ description: 'desc' });
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/title required/);
  });

  it('POST /api/tasks fails with missing description', async () => {
    const res = await request(app).post('/api/tasks').send({ title: 'title' });
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/description required/);
  });
});
