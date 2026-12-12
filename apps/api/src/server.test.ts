import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
process.env.DATABASE_URL = 'postgresql://affairz:affairz@localhost:5432/affairz';
process.env.JWT_SECRET = 'test-secret-long-enough';
process.env.WEB_ORIGINS = 'http://localhost:5173,http://127.0.0.1:5173';
let app: typeof import('./server').app;
beforeAll(async () => { ({ app } = await import('./server')); });
describe('health', () => { it('returns a healthy API response', async () => { const response = await request(app).get('/api/v1/health'); expect(response.status).toBe(200); expect(response.body).toEqual({ success: true, data: { status: 'ok', service: 'affairz-api' } }); }); });
describe('cors', () => { it('allows both local development origins', async () => { for (const origin of ['http://localhost:5173', 'http://127.0.0.1:5173']) { const response = await request(app).options('/api/v1/health').set('Origin', origin).set('Access-Control-Request-Method', 'GET'); expect(response.headers['access-control-allow-origin']).toBe(origin); } }); });
