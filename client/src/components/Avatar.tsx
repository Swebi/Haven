import { Blobatar } from '@blobatar/react';
import { useGaze } from '@blobatar/react/gaze';
import { happy, idle, shy, thinking } from 'blobatar/expression';
import 'blobatar/motion.css';
import 'blobatar/gaze.css';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/*
 * The ONE place avatar settings live. Avatars are the single sanctioned exception to
 * Haven's one-accent rule (see CLAUDE.md), and they only appear on the account button and
 * the login/register pages.
 *
 * PRIVACY: the avatar is generated in this browser by the `blobatar` package. Never switch
 * to the hosted blobatar.dev endpoint: that would send the user's email to a third party.
 */

const EXPRESSIONS = { idle, thinking, happy, shy } as const;
export type AvatarExpression = keyof typeof EXPRESSIONS;

/**
 * Flat, solid body colours in the spirit of the Grok icon sheet, kept inside Haven's palette:
 * sage, olive, teal, taupe and blue. Each stays visible on both the cream and the
 * near-black surface, with eyes chosen for contrast. The email picks one, deterministically.
 */
const EYES = '#fffdf8';
const BODIES = [
  { body: '#6f8b5c', eyes: EYES }, // light sage
  { body: '#536f41', eyes: EYES }, // Haven sage
  { body: '#4a6340', eyes: EYES }, // moss
  { body: '#7a8a47', eyes: EYES }, // olive
  { body: '#3f7a68', eyes: EYES }, // teal
  { body: '#8c7b66', eyes: EYES }, // taupe
  { body: '#3f6fb5', eyes: EYES }, // blue
  { body: '#5a82c8', eyes: EYES }, // soft blue
] as const;
/** Chunkier, shorter pill eyes, like the Grok sheet. Everything else still comes from the email. */
const TRAITS = { 'eye.rx': 0.95, 'eye.scale': 0.9, 'eye.ratio': 0.2 };
/** How far the eyes travel when following the cursor, in viewBox units (the face is 100 wide). */
const GAZE_TRAVEL = 3;

/** FNV-1a. Small, stable, and only used to choose a colour. */
function swatchFor(seed: string) {
  let h = 0x811c9dc5;
  for (const ch of seed.trim().toLowerCase()) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return BODIES[h % BODIES.length] ?? BODIES[0];
}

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
