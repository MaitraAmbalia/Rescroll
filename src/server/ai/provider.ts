import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { getEnv } from "@/server/env";

const state = globalThis as typeof globalThis & { claudeClient?: Anthropic };

/** Returns null when AI is turned off. No network call happens until a caller sends a request. */
export function getClaude() {
  const env = getEnv();
  if (env.AI_PROVIDER === "none") return null;
  // The SDK also resolves ANTHROPIC_AUTH_TOKEN or an `ant auth login` profile when no key is set.
  state.claudeClient ??= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY || undefined, timeout: 60_000, maxRetries: 2 });
  return { client: state.claudeClient, model: env.ANTHROPIC_MODEL };
}

export function aiStatus() {
  const env = getEnv();
  return env.AI_PROVIDER === "none"
    ? { enabled: false as const, model: null }
    : { enabled: true as const, model: env.ANTHROPIC_MODEL };
}
