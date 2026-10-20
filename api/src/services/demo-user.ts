import { HttpError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';

/** The shared demo login. Not a password people can use; see POST /api/auth/demo. */
export const DEMO_EMAIL = 'demo@haven.local';

export async function isDemoUser(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isDemo: true },
  });
  return user?.isDemo === true;
}

export function demoForbidden(message = 'Gmail is turned off in the demo.'): HttpError {
  return new HttpError(403, message, 'demo_forbidden');
}
