/**
 * Instagram publishing through Meta's official Instagram API with Instagram Login
 * (Phase 13, ADR-032). Endpoints and errors verified against Meta's documentation on
 * 2026-10-10: create a REELS container from a public video URL, poll its `status_code`,
 * then `media_publish`. Token: a long-lived Instagram User access token with
 * `instagram_business_basic` and `instagram_business_content_publish`, kept in server
 * environment variables only and sent in the Authorization header (never in a URL).
 *
 * No browser automation, scraping or private APIs. Nothing here simulates success.
 */

export type InstagramConfig = {
  userId: string;
  accessToken: string;
  apiVersion: string;
  /** Publishing API calls are made only when INSTAGRAM_PUBLISHING_ENABLED=true. */
  publishingEnabled: boolean;
};

export type ContainerStatus = "EXPIRED" | "ERROR" | "FINISHED" | "IN_PROGRESS" | "PUBLISHED";

export type ErrorKind =
  /** Invalid or expired token: stop publishing until an admin fixes the credentials. */
  | "auth"
  /** Missing permission, restricted account or unsupported feature: needs a human. */
  | "permission"
  /** Throttled or daily publishing limit: try later. */
  | "rate_limit"
  /** The container failed or expired: create a new one. */
  | "container"
  /** The video isn't ready yet: poll again. */
  | "not_ready"
  /** The video itself was rejected (format, size): don't retry. */
  | "media"
  /** Network, timeout or server error: retry with backoff. Outcome may be unknown. */
  | "transient";

export class InstagramError extends Error {
  constructor(
    readonly kind: ErrorKind,
    message: string,
    readonly code?: number,
    readonly subcode?: number
  ) {
    super(message);
    this.name = "InstagramError";
  }
}

export interface InstagramClient {
  verify(): Promise<{ userId: string; username: string }>;
  publishingQuota(): Promise<{ used: number; total: number }>;
  createReelContainer(input: { videoUrl: string; caption: string }): Promise<string>;
  containerStatus(containerId: string): Promise<ContainerStatus>;
  publish(containerId: string): Promise<string>;
  permalink(mediaId: string): Promise<string | null>;
}

const USER_ID = /^\d{5,30}$/;
const VERSION = /^v\d{1,3}\.\d$/;

/** Reads the environment. Returns null unless both the account id and token look valid. */
export function loadInstagramConfig(
  env: Record<string, string | undefined> = process.env
): InstagramConfig | null {
  const userId = env.INSTAGRAM_USER_ID?.trim() ?? "";
  const accessToken = env.INSTAGRAM_ACCESS_TOKEN?.trim() ?? "";
  if (!USER_ID.test(userId) || accessToken.length < 20 || /\s/.test(accessToken)) return null;
  const version = env.INSTAGRAM_API_VERSION?.trim() || "v25.0";
  return {
    userId,
    accessToken,
    apiVersion: VERSION.test(version) ? version : "v25.0",
    publishingEnabled: env.INSTAGRAM_PUBLISHING_ENABLED === "true",
  };
}

/** Maps a Graph API error to how the publisher should react. */
export function classifyError(status: number, code?: number, subcode?: number): ErrorKind {
  if (code === 190 || code === 102 || status === 401) return "auth";
  if (subcode === 2207042 || code === 4 || code === 17 || code === 32 || code === 613)
    return "rate_limit";
  if (status === 429) return "rate_limit";
  if (subcode === 2207027 || code === 9007) return "not_ready";
  if (subcode === 2207008 || subcode === 2207032 || subcode === 2207053) return "container";
  if (subcode === 2207026 || code === 352) return "media";
  if (code === 10 || code === 200 || code === 25 || subcode === 2207050 || status === 403)
    return "permission";
  if (subcode === 2207001 || code === 1 || code === 2 || status >= 500) return "transient";
  return status >= 400 && status < 500 ? "media" : "transient";
}

type Fetch = typeof fetch;

export class GraphInstagramClient implements InstagramClient {
  private readonly base: string;
  constructor(
    private readonly config: InstagramConfig,
    private readonly fetchImpl: Fetch = (input, init) => fetch(input, init),
    private readonly timeoutMs = 15_000
  ) {
    this.base = `https://graph.instagram.com/${config.apiVersion}`;
  }

  private async call<T>(method: "GET" | "POST", path: string, body?: object): Promise<T> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.base}/${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.config.accessToken}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(this.timeoutMs),
        cache: "no-store",
      });
    } catch (error) {
      // Includes timeouts: the request may or may not have reached Instagram.
      throw new InstagramError("transient", `network: ${(error as Error).name}`);
    }
    const data = (await response.json().catch(() => ({}))) as {
      error?: { message?: string; code?: number; error_subcode?: number };
    } & T;
    if (!response.ok || data.error) {
      const code = data.error?.code;
      const subcode = data.error?.error_subcode;
      const kind = classifyError(response.status, code, subcode);
      // Meta's messages never contain the token; keep only a short, redacted summary.
      const message = `instagram ${response.status} code=${code ?? "-"} subcode=${subcode ?? "-"}: ${String(data.error?.message ?? "").slice(0, 120)}`;
      throw new InstagramError(kind, message, code, subcode);
    }
    return data;
  }

  async verify() {
    const me = await this.call<{ user_id?: string; id?: string; username?: string }>(
      "GET",
      "me?fields=user_id,username"
    );
    return { userId: String(me.user_id ?? me.id ?? ""), username: String(me.username ?? "") };
  }

  async publishingQuota() {
    const result = await this.call<{
      data?: { quota_usage?: number; config?: { quota_total?: number } }[];
    }>("GET", `${this.config.userId}/content_publishing_limit?fields=quota_usage,config`);
    const entry = result.data?.[0];
    return { used: entry?.quota_usage ?? 0, total: entry?.config?.quota_total ?? 100 };
  }

  async createReelContainer(input: { videoUrl: string; caption: string }) {
    const result = await this.call<{ id?: string }>("POST", `${this.config.userId}/media`, {
      media_type: "REELS",
      video_url: input.videoUrl,
      caption: input.caption,
      share_to_feed: true,
    });
    if (!result.id) throw new InstagramError("transient", "container id missing");
    return result.id;
  }

  async containerStatus(containerId: string) {
    const result = await this.call<{ status_code?: ContainerStatus }>(
      "GET",
      `${encodeURIComponent(containerId)}?fields=status_code`
    );
    if (!result.status_code) throw new InstagramError("transient", "status missing");
    return result.status_code;
  }

  async publish(containerId: string) {
    const result = await this.call<{ id?: string }>("POST", `${this.config.userId}/media_publish`, {
      creation_id: containerId,
    });
    if (!result.id) throw new InstagramError("transient", "media id missing");
    return result.id;
  }

  async permalink(mediaId: string) {
    try {
      const result = await this.call<{ permalink?: string }>(
        "GET",
        `${encodeURIComponent(mediaId)}?fields=permalink`
      );
      return typeof result.permalink === "string" && result.permalink.startsWith("https://")
        ? result.permalink
        : null;
    } catch {
      return null; // best effort; the publication is already confirmed
    }
  }
}
