import { ruleCategorizer } from './rule-categorizer.js';
import type { Categorizer } from './types.js';

export type { Categorizer, CategorizeInput } from './types.js';
export { llmCategorizer } from './llm-categorizer.js';

/** The categorizer used at import (sync job, reparse). The LLM one runs later, in ai-tagging. */
export const categorizer: Categorizer = ruleCategorizer;
