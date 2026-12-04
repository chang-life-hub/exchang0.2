import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApiApp } from '../server/app.ts';

const app = createApiApp();

interface VercelCompatRequest extends IncomingMessage {
  body?: unknown;
  _body?: boolean;
}

export default function handler(req: VercelCompatRequest, res: ServerResponse) {
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      const forwardedPath = parsed.searchParams.get('__path');
      if (forwardedPath !== null) {
        parsed.searchParams.delete('__path');
        const cleanSubPath = forwardedPath.replace(/^\/+/, '');
        const qs = parsed.searchParams.toString();
        req.url = `/api/${cleanSubPath}${qs ? `?${qs}` : ''}`;
      }
    } catch {
      // Keep original req.url if URL parsing fails
    }
  }

  // Vercel may pre-parse JSON bodies (as object, string, or Buffer); normalize so Express handlers always see parsed req.body
  try {
    if (req.body !== undefined) {
      if (typeof req.body === 'string') {
        const trimmed = req.body.trim();
        if (trimmed) {
          try {
            req.body = JSON.parse(trimmed);
          } catch {
            // Leave raw body if not JSON
          }
        } else {
          req.body = {};
        }
      } else if (Buffer.isBuffer(req.body)) {
        const trimmed = req.body.toString('utf8').trim();
        if (trimmed) {
          try {
            req.body = JSON.parse(trimmed);
          } catch {
            // Leave raw body if not JSON
          }
        } else {
          req.body = {};
        }
      }
      req._body = true;
    }
  } catch {
    // Ignore malformed body accessor edge cases
  }

  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
