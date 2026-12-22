import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from './server';
import { clientIp } from './lib/clientIp';

describe('disallowed origins', () => {
  it('get a clean 403 with no CORS allow header, on a normal request and on a preflight', async () => {
    const get = await request(app).get('/api/v1/health').set('Origin', 'https://evil.example');
    expect(get.status).toBe(403);
    expect(get.headers['access-control-allow-origin']).toBeUndefined();
    const pre = await request(app).options('/api/v1/health').set('Origin', 'https://evil.example').set('Access-Control-Request-Method', 'GET');
    expect(pre.status).toBe(403);
  });
  it('still allows the configured origin and requests without an Origin header', async () => {
    expect((await request(app).get('/api/v1/health').set('Origin', 'http://localhost:5173')).status).toBe(200);
    expect((await request(app).get('/api/v1/health')).status).toBe(200);
  });
});

describe('clientIp', () => {
  const req = (headers: Record<string, string>, ip = '10.9.9.9') => ({ headers, ip }) as never;
  it('uses req.ip unless a client IP header is configured', () => {
    expect(clientIp(req({ 'cf-connecting-ip': '203.0.113.7' }), undefined)).toBe('10.9.9.9');
  });
  it('uses the configured header when it holds a valid address, otherwise falls back', () => {
    expect(clientIp(req({ 'cf-connecting-ip': '203.0.113.7' }), 'CF-Connecting-IP')).toBe('203.0.113.7');
    expect(clientIp(req({ 'cf-connecting-ip': 'not-an-ip' }), 'cf-connecting-ip')).toBe('10.9.9.9');
    expect(clientIp(req({}), 'cf-connecting-ip')).toBe('10.9.9.9');
  });
});
