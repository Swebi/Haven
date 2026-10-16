import { ruleCategorizer } from './rule-categorizer.js';
import type { Categorizer } from './types.js';

export type { Categorizer, CategorizeInput } from './types.js';

/** The categorizer used by the sync job. Swap the implementation here. */
export const categorizer: Categorizer = ruleCategorizer;
