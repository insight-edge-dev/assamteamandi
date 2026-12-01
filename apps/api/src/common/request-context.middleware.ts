import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export function requestContext(
  _request: Request,
  response: Response,
  next: NextFunction,
): void {
  // Generate server-owned IDs; never trust client-supplied log content.
  const requestId = randomUUID();
  const started = performance.now();
  response.setHeader('x-request-id', requestId);
  if ((process.env.DEPLOYMENT_ENV ?? process.env.NODE_ENV) !== 'production')
    response.setHeader('x-robots-tag', 'noindex, nofollow');
  response.once('finish', () => {
    // Deliberately exclude URL/query, headers, bodies and destinations.
    process.stdout.write(
      `${JSON.stringify({
        event: 'http_request',
        request_id: requestId,
        status: response.statusCode,
        duration_ms: Math.round(performance.now() - started),
      })}\n`,
    );
  });
  next();
}
