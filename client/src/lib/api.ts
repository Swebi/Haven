import { clearAuthHint } from './authHint';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface ErrorBody {
  error?: { code?: string; message?: string };
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/** The one way the client talks to the API. Cookies carry the session. */
export async function api<T>(
  path: string,
  options: { method?: Method; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      credentials: 'same-origin',
      headers: options.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (err) {
    // A request the caller cancelled is not a network problem.
    if (options.signal?.aborted) throw err;
    throw new ApiError(
      0,
      'network',
      'cannot reach the Haven API. check that the api server is running.',
    );
  }

  if (res.status === 204) return undefined as T;

  const data: unknown = await res.json().catch(() => null);
  if (options.signal?.aborted) throw new DOMException('The request was cancelled.', 'AbortError');
  if (!res.ok) {
    // The session is gone: `/` paints the landing next time, not the app's loading screen.
    if (res.status === 401) clearAuthHint();
    const err = (data as ErrorBody | null)?.error;
    throw new ApiError(
      res.status,
      err?.code ?? 'error',
      err?.message ?? `The API answered with status ${res.status}.`,
    );
  }
  return data as T;
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'unexpected error.';
}
