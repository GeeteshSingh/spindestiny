// @vitest-environment node
import { describe, expect, it } from "vitest";
import { loadBusiness } from "@/lib/server/business";
import { authorised, secretConfigured } from "@/lib/server/bearer";

const GOOD = "k".repeat(40);

describe("shared CRON_SECRET rule", () => {
  it("accepts only an unpadded secret of at least 32 characters", () => {
    expect(secretConfigured(GOOD)).toBe(true);
    for (const bad of [
      undefined,
      "",
      "k".repeat(31),
      ` ${GOOD}`,
      `${GOOD} `,
      " ".repeat(40),
      `\t${GOOD}\n`,
    ])
      expect(secretConfigured(bad), JSON.stringify(bad)).toBe(false);
  });

  it("authentication is unchanged for a valid secret and never accepts an unusable one", () => {
    expect(authorised(`Bearer ${GOOD}`, GOOD)).toBe(true);
    expect(authorised(`Bearer ${GOOD}x`, GOOD)).toBe(false);
    expect(authorised(null, GOOD)).toBe(false);
    const padded = `${GOOD} `;
    expect(authorised(`Bearer ${padded}`, padded)).toBe(false);
  });

  it("the privacy page's clean-up claim matches what the cron endpoint accepts", () => {
    for (const secret of [
      undefined,
      "",
      "k".repeat(31),
      GOOD,
      ` ${GOOD}`,
      `${GOOD} `,
      " ".repeat(40),
    ]) {
      const pageSaysCleanupRuns = loadBusiness({ CRON_SECRET: secret }).cleanupScheduled;
      const cronAcceptsItsOwnSecret =
        secret !== undefined && authorised(`Bearer ${secret}`, secret);
      expect(pageSaysCleanupRuns, JSON.stringify(secret)).toBe(cronAcceptsItsOwnSecret);
    }
  });
});
