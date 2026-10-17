import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { HttpError } from '../lib/errors.js';
import { redactSensitive } from '../parsers/index.js';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'invalid_request',
        message: err.issues[0]?.message ?? 'Invalid request.',
        fields: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }
  // Malformed JSON bodies from express.json()
  if (err instanceof SyntaxError && 'status' in err && err.status === 400) {
    res
      .status(400)
      .json({ error: { code: 'invalid_json', message: 'Request body is not valid JSON.' } });
    return;
  }
  console.error(
    'Unhandled error:',
    redactSensitive(err instanceof Error ? (err.stack ?? err.message) : String(err)),
  );
  res
    .status(500)
    .json({ error: { code: 'internal', message: 'Something went wrong on the server.' } });
}
