import { Blobatar } from '@blobatar/react';
import { useGaze } from '@blobatar/react/gaze';
import 'blobatar/motion.css';
import 'blobatar/gaze.css';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { EXPRESSIONS, GAZE_TRAVEL, TRAITS, swatchFor, type AvatarExpression } from './avatarConfig';

export type { AvatarExpression } from './avatarConfig';

// Settings live in avatarConfig.ts. The navbar's live avatar is LiveAvatar.tsx: it needs
// motion/react and this one does not, so the landing draws an avatar without that library.

interface Props {
  /** Seed for the creature. Usually the user's email. */
  email: string;
  size: number;
  expression?: AvatarExpression;
  /** "hover" animates on pointer hover; "always" idles continuously. */
  animate?: 'hover' | 'always';
  /** Eyes follow the cursor. */
  gaze?: boolean;
  className?: string;
}

export function Avatar({
  email,
  size,
  expression = 'idle',
  animate,
  gaze = false,
  className,
}: Props) {
  const reduced = useReducedMotion();
  const seed = email.trim() || 'haven';
  const swatch = swatchFor(seed);
  const { ref } = useGaze({ travel: GAZE_TRAVEL, lookAt: 'pointer' });
  const label = email.trim() ? `Avatar for ${email.trim()}` : 'Haven avatar';
  const common = {
    name: seed,
    size,
    title: label,
    palette: { head: swatch.body, eye: swatch.eyes },
    traits: TRAITS,
    expression: EXPRESSIONS[expression],
    className,
  };

  // Reduced motion: a static picture. No idle animation, no gaze, no morph.
  if (reduced || !animate) {
    return <Blobatar {...common} alt={label} />;
  }
  return <Blobatar {...common} animate={animate} ref={gaze ? ref : undefined} />;
}
