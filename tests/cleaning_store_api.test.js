const request = require('supertest');
const app = require('../cleaning_store_api');

describe('Health endpoint', () => {
  test('GET /api/health responde 200 y status OK', async () => {
    const res = await request(app).get('/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('status', 'OK');
  });
});
