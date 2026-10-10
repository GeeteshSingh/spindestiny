// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  GraphInstagramClient,
  InstagramError,
  classifyError,
  loadInstagramConfig,
} from "@/lib/instagram/client";

const TOKEN = "IGAAtesttokentesttokentesttoken123";
const config = {
  userId: "17841400000000001",
  accessToken: TOKEN,
  apiVersion: "v25.0",
  publishingEnabled: true,
};

function mockFetch(responses: { status: number; body: unknown }[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const impl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const next = responses.shift() ?? { status: 500, body: {} };
    return new Response(JSON.stringify(next.body), {
      status: next.status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return { impl, calls };
}

describe("Instagram configuration (Phase 13)", () => {
  it("needs a numeric account id and a token; publishing is off unless explicitly true", () => {
    expect(loadInstagramConfig({})).toBeNull();
    expect(
      loadInstagramConfig({ INSTAGRAM_USER_ID: "abc", INSTAGRAM_ACCESS_TOKEN: TOKEN })
    ).toBeNull();
    expect(
      loadInstagramConfig({
        INSTAGRAM_USER_ID: "17841400000000001",
        INSTAGRAM_ACCESS_TOKEN: "short",
      })
    ).toBeNull();
    expect(
      loadInstagramConfig({
        INSTAGRAM_USER_ID: "17841400000000001",
        INSTAGRAM_ACCESS_TOKEN: "has space in the token value",
      })
    ).toBeNull();
    const c = loadInstagramConfig({
      INSTAGRAM_USER_ID: "17841400000000001",
      INSTAGRAM_ACCESS_TOKEN: TOKEN,
    });
    expect(c).toMatchObject({ apiVersion: "v25.0", publishingEnabled: false });
    expect(
      loadInstagramConfig({
        INSTAGRAM_USER_ID: "17841400000000001",
        INSTAGRAM_ACCESS_TOKEN: TOKEN,
        INSTAGRAM_PUBLISHING_ENABLED: "yes",
      })?.publishingEnabled
    ).toBe(false);
    expect(
      loadInstagramConfig({
        INSTAGRAM_USER_ID: "17841400000000001",
        INSTAGRAM_ACCESS_TOKEN: TOKEN,
        INSTAGRAM_PUBLISHING_ENABLED: "true",
        INSTAGRAM_API_VERSION: "evil/../",
      })
    ).toMatchObject({ publishingEnabled: true, apiVersion: "v25.0" });
  });
});

describe("error classification (Meta error codes)", () => {
  it.each([
    [400, 190, undefined, "auth"],
    [401, undefined, undefined, "auth"],
    [400, 4, undefined, "rate_limit"],
    [400, 9, 2207042, "rate_limit"],
    [429, undefined, undefined, "rate_limit"],
    [400, 9007, 2207027, "not_ready"],
    [400, 24, 2207008, "container"],
    [400, -1, 2207032, "container"],
    [400, -1, 2207053, "container"],
    [400, 352, 2207026, "media"],
    [400, 10, 9053, "permission"],
    [400, 25, 2207050, "permission"],
    [500, -1, 2207001, "transient"],
    [503, undefined, undefined, "transient"],
  ] as const)("HTTP %i code %s subcode %s → %s", (status, code, subcode, kind) => {
    expect(classifyError(status, code, subcode)).toBe(kind);
  });
});

describe("Graph API client", () => {
  it("creates a REELS container with the token in the Authorization header only", async () => {
    const { impl, calls } = mockFetch([{ status: 200, body: { id: "c-1" } }]);
    const client = new GraphInstagramClient(config, impl);
    await expect(
      client.createReelContainer({ videoUrl: "https://blob.example/v.mp4", caption: "Hi" })
    ).resolves.toBe("c-1");
    const [call] = calls;
    expect(call!.url).toBe("https://graph.instagram.com/v25.0/17841400000000001/media");
    expect(call!.url).not.toContain(TOKEN);
    expect(call!.init.method).toBe("POST");
    expect((call!.init.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`);
    expect(JSON.parse(String(call!.init.body))).toEqual({
      media_type: "REELS",
      video_url: "https://blob.example/v.mp4",
      caption: "Hi",
      share_to_feed: true,
    });
  });

  it("polls status, publishes the container, and reads the permalink", async () => {
    const { impl, calls } = mockFetch([
      { status: 200, body: { status_code: "IN_PROGRESS" } },
      { status: 200, body: { id: "m-9" } },
      { status: 200, body: { permalink: "https://www.instagram.com/reel/abc/" } },
    ]);
    const client = new GraphInstagramClient(config, impl);
    expect(await client.containerStatus("c-1")).toBe("IN_PROGRESS");
    expect(await client.publish("c-1")).toBe("m-9");
    expect(await client.permalink("m-9")).toBe("https://www.instagram.com/reel/abc/");
    expect(calls[0]!.url).toBe("https://graph.instagram.com/v25.0/c-1?fields=status_code");
    expect(calls[1]!.url).toBe("https://graph.instagram.com/v25.0/17841400000000001/media_publish");
    expect(JSON.parse(String(calls[1]!.init.body))).toEqual({ creation_id: "c-1" });
  });

  it("turns API errors into typed errors without leaking the token", async () => {
    const { impl } = mockFetch([
      {
        status: 400,
        body: {
          error: { message: "Error validating access token", code: 190, error_subcode: 463 },
        },
      },
    ]);
    const client = new GraphInstagramClient(config, impl);
    const error = await client
      .createReelContainer({ videoUrl: "https://x.example/v.mp4", caption: "" })
      .catch((e) => e);
    expect(error).toBeInstanceOf(InstagramError);
    expect(error).toMatchObject({ kind: "auth", code: 190 });
    expect(String(error.message)).not.toContain(TOKEN);
  });

  it("network failures and timeouts are transient; a bad permalink is ignored", async () => {
    const failing = (async () => {
      throw new DOMException("timed out", "TimeoutError");
    }) as typeof fetch;
    const client = new GraphInstagramClient(config, failing);
    await expect(client.publish("c")).rejects.toMatchObject({ kind: "transient" });
    expect(await client.permalink("m")).toBeNull();
    const { impl } = mockFetch([{ status: 200, body: { permalink: "javascript:alert(1)" } }]);
    expect(await new GraphInstagramClient(config, impl).permalink("m")).toBeNull();
  });

  it("reads the publishing quota and verifies the account", async () => {
    const { impl } = mockFetch([
      {
        status: 200,
        body: { data: [{ quota_usage: 3, config: { quota_total: 100, quota_duration: 86400 } }] },
      },
      { status: 200, body: { user_id: "17841400000000001", username: "spindestiny" } },
    ]);
    const client = new GraphInstagramClient(config, impl);
    expect(await client.publishingQuota()).toEqual({ used: 3, total: 100 });
    expect(await client.verify()).toEqual({ userId: "17841400000000001", username: "spindestiny" });
  });
});
