import type { RateLimitStore } from "./store";

/** Upstash Redis over its REST pipeline API. No SDK dependency. */
export class UpstashRateLimitStore implements RateLimitStore {
  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  async count(key: string): Promise<number> {
    const [scard] = await this.pipeline([["SCARD", key]]);
    return Number(scard ?? 0);
  }

  async add(key: string, member: string, expireAtMs: number): Promise<void> {
    await this.pipeline([
      ["SADD", key, member],
      ["PEXPIREAT", key, String(expireAtMs)],
    ]);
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
