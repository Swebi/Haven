import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Keyboard focus for selectable things (account strips, card faces): a 2px outline 2px
 * outside, with a real (transparent) gap. Distinct from selection, which is the element's own
 * 1px sage border, so a selected and focused item reads as both.
 */
export const FOCUS_RING =
  'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring';
