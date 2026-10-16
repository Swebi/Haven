export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code = 'error',
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export const unauthorized = (message = 'Sign in to continue.') =>
  new HttpError(401, message, 'unauthorized');
export const notFound = (message = 'Not found.') => new HttpError(404, message, 'not_found');
