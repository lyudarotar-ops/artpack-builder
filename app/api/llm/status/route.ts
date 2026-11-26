import { handleError, json, requireUser } from '@/lib/http';
import { llmStatus } from '@/lib/llm';

/**
 * Diagnostic endpoint: reports which LLM provider is configured.
 * Never returns the key, the token or any part of them.
 */
export async function GET() {
  try {
    requireUser();
    return json(llmStatus());
  } catch (err) {
    return handleError(err);
  }
}
