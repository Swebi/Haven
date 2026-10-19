import { happy, idle, shy, thinking } from 'blobatar/expression';

/*
 * The ONE place avatar settings live (Avatar.tsx draws the plain avatar, LiveAvatar.tsx the
 * navbar's live one). Avatars are the single sanctioned exception to Haven's one-accent rule
 * (see CLAUDE.md): the account button, the login/register pages and the landing's stage.
 *
 * PRIVACY: the avatar is generated in this browser by the `blobatar` package. Never switch
 * to the hosted blobatar.dev endpoint: that would send the user's email to a third party.
 */

/**
 * Tuning for the live navbar avatar (LiveAvatar.tsx). Every timing (ms) and magnitude lives here.
 * Pixel values are CSS pixels; degrees are degrees; scales are factors.
 */
export const LIFE = {
  idle: {
    breatheMs: 3500,
    breatheScale: 1.04,
    floatMs: 4500,
    floatPx: 2,
    wobbleMs: 6200,
    wobbleDeg: 2,
    wobbleSkewDeg: 0.6,
  },
  blink: {
    minGapMs: 2500,
    maxGapMs: 6000,
    durationMs: 140,
    closedScaleY: 0.1,
    doubleChance: 0.2,
    doubleGapMs: 90,
  },
  eyes: {
    /** Gaze travel in viewBox units (face is 100 wide). Larger than the body lean: parallax. */
    travel: 7,
    /** Pursuit time constant: the lag that makes tracking feel organic. */
    settleMs: 160,
    /** With the pointer still this long, the eyes glance around on their own. */
    glanceAfterMs: 2000,
    glanceStepMs: 650,
    /** How far away (px) the glance targets sit from the face. */
    glanceReachPx: 240,
    hoverWiden: 1.15,
  },
  lean: {
    maxPx: 3,
    maxDeg: 4,
    /** Pointer distance (px) at which the lean reaches its maximum. */
    reachPx: 320,
    stiffness: 120,
    damping: 14,
  },
  hover: { scaleX: 1.08, scaleY: 0.94, overshoot: 0.98, durationMs: 420 },
  hop: {
    heightPx: 6,
    upStretch: [0.94, 1.08] as const,
    landSquash: [1.1, 0.9] as const,
    durationMs: 620,
    happyEyesMs: 600,
  },
  personality: {
    minGapMs: 8000,
    maxGapMs: 15000,
    wobbleDeg: 6,
    wobbleMs: 700,
    shimmyPx: 1.5,
    shimmyMs: 520,
  },
  sync: {
    bounceMs: 520,
    bouncePx: 3,
    dartMs: 380,
    dartReachPx: 160,
    droopPx: 3,
    droopDeg: -6,
    droopScaleY: 0.92,
    droopHoldMs: 700,
    recoverMs: 500,
  },
} as const;

export const EXPRESSIONS = { idle, thinking, happy, shy } as const;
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
export const TRAITS = { 'eye.rx': 0.95, 'eye.scale': 0.9, 'eye.ratio': 0.2 };
/** How far the eyes travel when following the cursor, in viewBox units (the face is 100 wide). */
export const GAZE_TRAVEL = 3;

/** FNV-1a. Small, stable, and only used to choose a colour. */
export function swatchFor(seed: string) {
  let h = 0x811c9dc5;
  for (const ch of seed.trim().toLowerCase()) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return BODIES[h % BODIES.length] ?? BODIES[0];
}
