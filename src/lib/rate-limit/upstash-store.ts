import type { RateLimitStore, WindowSlot } from "./store";

/**
 * Atomic admission, run by Redis as one script (scripts execute without interleaving).
 * KEYS[i]: window set; ARGV[1]: member; ARGV[2i]: limit i; ARGV[2i+1]: expire-at ms.
 * Returns the 1-based indexes of windows that refused; adds the member only if none did.
 */
export const ADMIT_SCRIPT = `
local member = ARGV[1]
local denied = {}
for i = 1, #KEYS do
  local limit = tonumber(ARGV[2 * i])
  if redis.call('SISMEMBER', KEYS[i], member) == 0 and redis.call('SCARD', KEYS[i]) >= limit then
    table.insert(denied, i)
  end
end
if #denied == 0 then
  for i = 1, #KEYS do
    redis.call('SADD', KEYS[i], member)
    redis.call('PEXPIREAT', KEYS[i], ARGV[2 * i + 1])
  end
end
return denied
`.trim();

/** Upstash Redis over its REST pipeline API. No SDK dependency. */
export class UpstashRateLimitStore implements RateLimitStore {
  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  async admit(member: string, slots: readonly WindowSlot[]) {
    const args = slots.flatMap((s) => [String(s.limit), String(s.expireAtMs)]);
    const [result] = await this.pipeline([
      ["EVAL", ADMIT_SCRIPT, String(slots.length), ...slots.map((s) => s.key), member, ...args],
    ]);
    const denied = Array.isArray(result) ? result.map((i) => Number(i) - 1) : [];
    return { denied };
  }

  private async pipeline(commands: string[][]): Promise<unknown[]> {
    const response = await this.fetchImpl(`${this.url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Upstash request failed with HTTP ${response.status}`);
    const results = (await response.json()) as { result?: unknown; error?: string }[];
    const failed = results.find((r) => r.error);
    if (failed) throw new Error(`Upstash command failed: ${failed.error}`);
    return results.map((r) => r.result);
  }
}
