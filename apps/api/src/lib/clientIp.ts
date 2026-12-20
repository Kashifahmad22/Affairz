import net from 'node:net';
import type { Request } from 'express';

/**
 * The address used to key rate limits. By default this is Express's `req.ip`. Behind a CDN that puts the visitor's address in its own header
 * (for example `cf-connecting-ip` on Cloudflare), `req.ip` can be a rotating edge address, which gives every request a fresh budget.
 * Setting CLIENT_IP_HEADER to that header name uses it instead. Only set it when every request really passes through that CDN, because the
 * header can otherwise be forged by the caller. An invalid or missing header value falls back to `req.ip`.
 */
export function clientIp(req: Request, headerName = process.env.CLIENT_IP_HEADER): string {
  if (headerName) {
    const raw = req.headers[headerName.trim().toLowerCase()];
    const value = (Array.isArray(raw) ? raw[0] : raw)?.split(',')[0]?.trim();
    if (value && net.isIP(value)) return value;
  }
  return req.ip ?? '';
}
