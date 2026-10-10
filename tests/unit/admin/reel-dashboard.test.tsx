import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReelDashboardView, RenderDetailView } from "@/components/admin/reel-dashboard";
import { REEL_REACTION_THRESHOLDS } from "@/config/reel-reactions";
import { AUTO_PUBLISH_CONFIRMATION } from "@/config/publishing";
import type { ReelDashboard, RenderDetail } from "@/lib/admin/reels-dashboard";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh }),
}));

const RENDER_ID = "11111111-1111-4111-8111-111111111111";
const FAILED_ID = "22222222-2222-4222-8222-222222222222";
const PUB_ID = "33333333-3333-4333-8333-333333333333";

const preview = {
  hook: "11 wheels. 1 character. No rerolls.",
  verdict: ["Hits like a truck. Breaks like a teacup."],
  reveals: [{ wheelLabel: "Strength", display: "92", reaction: "Gravity filed a complaint." }],
  path: null,
};

function dashboard(overrides: Partial<ReelDashboard> = {}): ReelDashboard {
  return {
    templateVersion: 1,
    settings: {
      mode: "APPROVAL_REQUIRED",
      dailyLimit: 1,
      minSelectionScore: 40,
      autoRenderPerDay: 0,
      pausedAt: null,
      pausedReason: null,
      credentialsVerifiedAt: null,
      thresholds: REEL_REACTION_THRESHOLDS,
      thresholdsOverridden: false,
    },
    instagram: { configured: false, publishingEnabled: false, apiVersion: null, accountHint: null },
    publishedLast24h: 0,
    renderCounts: { SUCCEEDED: 1, FAILED: 1 },
    publicationCounts: { PENDING_REVIEW: 1 },
    review: [
      {
        id: PUB_ID,
        renderId: RENDER_ID,
        characterId: "abc123def456",
        name: "Captain Ember Vale",
        status: "PENDING_REVIEW",
        selectionScore: 52,
        selectionReasons: ["+14 rare rarity", "+12 unusual combination"],
        caption: "Captain Ember Vale: a Rare Hero. Score 371.\n\n#SpinDestiny",
        attempts: 0,
        lastError: null,
        permalink: null,
        mediaId: null,
        createdAt: "2026-10-16T09:00:00.000Z",
        approvedAt: null,
        publishedAt: null,
        durationMs: 41_800,
        preview,
      },
    ],
    renderQueue: [
      {
        id: FAILED_ID,
        characterId: "zzz123def456",
        name: "Doctor Null",
        status: "FAILED",
        templateVersion: 1,
        attempts: 3,
        maxAttempts: 3,
        failureReason: "chrome crashed",
        leaseUntil: null,
        durationMs: null,
        sizeBytes: null,
        eligible: false,
        publicVideo: false,
        createdAt: "2026-10-16T08:00:00.000Z",
        renderedAt: null,
        publication: null,
      },
    ],
    ready: [],
    history: [],
    candidates: [
      {
        id: "cand12345678",
        name: "Lady Quill",
        score: 61,
        reasons: ["+30 legendary rarity"],
        completedAt: "2026-10-16T07:00:00.000Z",
      },
    ],
    sessions: [
      {
        createdAt: "2026-10-16T07:00:00.000Z",
        status: "COMPLETED",
        revealed: 11,
        character: { id: "cand12345678", name: "Lady Quill", score: 455, rarity: "legendary" },
      },
      { createdAt: "2026-10-16T06:00:00.000Z", status: "OPEN", revealed: 3, character: null },
    ],
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  refresh.mockReset();
});

describe("reel dashboard (Phase 14)", () => {
  it("lets an admin inspect a video, its caption and its reaction text, and approve or reject it", () => {
    render(<ReelDashboardView data={dashboard()} />);
    const item = screen.getByTestId("review-item");
    const video = within(item).getByLabelText("Reel for Captain Ember Vale");
    expect(video.getAttribute("src")).toBe(`/api/admin/reels/${RENDER_ID}/video`);
    expect(within(item).getByRole("link", { name: "Download MP4" }).getAttribute("href")).toBe(
      `/api/admin/reels/${RENDER_ID}/video?download=1`
    );
    expect(item).toHaveTextContent("score 52");
    expect(item).toHaveTextContent("+12 unusual combination");
    expect(item).toHaveTextContent("#SpinDestiny");
    expect(item).toHaveTextContent("Gravity filed a complaint.");
    expect(item).toHaveTextContent("Hits like a truck");
    expect(within(item).getByRole("button", { name: "Approve" })).toBeTruthy();
    expect(within(item).getByRole("button", { name: "Reject" })).toBeTruthy();
  });

  it("shows failed-render diagnostics with a retry action", () => {
    render(<ReelDashboardView data={dashboard()} />);
    const failed = screen.getByTestId("render-item");
    expect(failed).toHaveTextContent("failed · attempt 3 of 3");
    expect(failed).toHaveTextContent("Last error: chrome crashed");
    expect(within(failed).getByRole("button", { name: "Retry render" })).toBeTruthy();
  });

  it("explains why publishing is or isn't active", () => {
    const state = (d: ReelDashboard) => {
      const { unmount } = render(<ReelDashboardView data={d} />);
      const text = screen.getByTestId("publishing-state").textContent;
      unmount();
      return text;
    };
    expect(state(dashboard())).toMatch(/Not connected/);
    const ig = {
      configured: true,
      publishingEnabled: true,
      apiVersion: "v25.0",
      accountHint: "0001",
    };
    expect(state(dashboard({ instagram: { ...ig, publishingEnabled: false } }))).toMatch(
      /Disabled in this environment/
    );
    expect(state(dashboard({ instagram: ig }))).toBe("Active");
    const base = dashboard();
    expect(
      state({
        ...base,
        instagram: ig,
        settings: {
          ...base.settings,
          pausedAt: "2026-10-16T09:00:00.000Z",
          pausedReason: "instagram_auth: expired",
        },
      })
    ).toMatch(/Paused since .*\(instagram_auth: expired\)/);
    expect(state({ ...base, settings: { ...base.settings, mode: "MANUAL" } })).toMatch(
      /manual mode/
    );
  });

  it("lists sessions without identifying visitors, and candidates with a make-reel action", () => {
    const { container } = render(<ReelDashboardView data={dashboard()} />);
    expect(screen.getByTestId("sessions")).toHaveTextContent("3 of 11");
    expect(container.innerHTML).not.toMatch(/tokenHash|idempotency|sessionId|sd_session/);
    expect(
      within(screen.getByTestId("candidates")).getByRole("button", { name: "Make reel" })
    ).toBeTruthy();
  });

  it("approving calls the admin API and refreshes", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ publication: {} }), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<ReelDashboardView data={dashboard()} />);
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/admin/publications/${PUB_ID}/approve`,
      expect.objectContaining({ method: "POST" })
    );
  });

  it("shows the server's refusal instead of failing silently", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error: { message: "This character already has a reel in the queue or published." },
            }),
            { status: 409 }
          )
      )
    );
    render(<ReelDashboardView data={dashboard()} />);
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already has a reel");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("has no automatically detectable accessibility violations", async () => {
    const { container } = render(
      <main>
        <ReelDashboardView data={dashboard()} />
      </main>
    );
    await act(async () => {});
    const results = await axe.run(container, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});

describe("publishing settings form", () => {
  it("asks for the typed confirmation before switching on automatic publishing", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<ReelDashboardView data={dashboard()} />);
    expect(screen.queryByLabelText(/to confirm/)).toBeNull();
    fireEvent.click(screen.getByLabelText("Automatic publishing"));
    const confirm = screen.getByLabelText(new RegExp(`Type “${AUTO_PUBLISH_CONFIRMATION}”`));
    fireEvent.change(confirm, { target: { value: AUTO_PUBLISH_CONFIRMATION } });
    fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = JSON.parse(
      String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body)
    );
    expect(body).toMatchObject({
      mode: "AUTO_PUBLISH",
      confirm: AUTO_PUBLISH_CONFIRMATION,
      dailyLimit: 1,
    });
    expect(body.reactionThresholds).toBeUndefined(); // unchanged thresholds aren't sent
  });

  it("sends changed reaction thresholds", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<ReelDashboardView data={dashboard()} />);
    fireEvent.change(screen.getByLabelText(/^Low stat/), { target: { value: "8" } });
    fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = JSON.parse(
      String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body)
    );
    expect(body.reactionThresholds).toEqual({ ...REEL_REACTION_THRESHOLDS, lowStat: 8 });
    expect(body.confirm).toBeUndefined();
  });
});

describe("render detail", () => {
  const detail: RenderDetail = {
    render: {
      ...dashboard().renderQueue[0]!,
      id: RENDER_ID,
      status: "SUCCEEDED",
      attempts: 1,
      durationMs: 41_800,
      sizeBytes: 5_000_000,
      eligible: true,
      renderedAt: "2026-10-16T09:00:00.000Z",
      failureReason: null,
      videoUrl: `/api/admin/reels/${RENDER_ID}/video`,
      requestCount: 1,
    },
    characterHidden: false,
    script: { pace: "standard" } as RenderDetail["script"],
    preview,
    publication: null,
    events: [
      { seq: 14, type: "VIDEO_RENDER_REQUESTED", at: "2026-10-16T08:00:00.000Z", note: null },
      {
        seq: 15,
        type: "VIDEO_RENDER_FAILED",
        at: "2026-10-16T08:01:00.000Z",
        note: "attempt 1: chrome crashed",
      },
      { seq: 16, type: "VIDEO_RENDER_COMPLETED", at: "2026-10-16T08:10:00.000Z", note: null },
    ],
  };
  it("shows the video, download, reactions and the render history", () => {
    render(<RenderDetailView detail={detail} />);
    expect(screen.getByLabelText("Reel for Doctor Null")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Download MP4" })).toBeTruthy();
    expect(screen.getByTestId("render-events")).toHaveTextContent(
      "failed · attempt 1: chrome crashed"
    );
    expect(screen.getByText("Not queued for publishing.")).toBeTruthy();
    expect(document.body).toHaveTextContent("v1 (standard)");
  });
});
