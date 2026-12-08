/**
 * Prompt library.
 *
 * Prompts are versioned strings in their own module so they can be reviewed,
 * diffed and A/B tested independently of the code that calls the model. Adding
 * a vertical (pharmacy, invoices, logistics) means adding a prompt file here -
 * no pipeline changes.
 */
export {
  VISION_SYSTEM_INSTRUCTION,
  VISION_PROMPT_VERSION,
  buildVisionUserPrompt,
} from './visionPrompt.js';
export {
  REASONING_SYSTEM_INSTRUCTION,
  REASONING_PROMPT_VERSION,
  buildReasoningUserPrompt,
} from './reasoningPrompt.js';
export type { ReasoningPromptInput } from './reasoningPrompt.js';
export { VISION_RESPONSE_SCHEMA, REASONING_RESPONSE_SCHEMA } from './schemas.js';
