import type { PrismaClient, Publication, ReelRender } from "@prisma/client";
import { REEL_TEMPLATE } from "@/config/reel-template";
import type { ReelReactionThresholds } from "@/config/reel-reactions";
import type { InstagramConfig } from "@/lib/instagram/client";
import { getSettings, publicationSummary, scoreCharacterRow } from "@/lib/publishing/service";
import { renderSummary } from "@/lib/reels/service";
import type { ReelScript } from "@/lib/reels/script";
import { effectiveThresholds } from "@/lib/reels/thresholds";

/**
 * Read models for the admin reel dashboard (Phase 14). Admin-only pages call these after
 * `requireAdmin()`. They return plain, serialisable data and leave out session ids,
 * tokens, IPs and raw event payloads; render events appear only as type, time and a
 * short reason.
 */

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export type ScriptPreview = {
  hook: string;
  verdict: string[];
  reveals: { wheelLabel: string; display: string; reaction: string }[];
  path: string | null;
};

const preview = (script: ReelScript): ScriptPreview => ({
  hook: script.hook,
  verdict: script.verdict,
  reveals: script.reveals.map((r) => ({
    wheelLabel: r.wheelLabel,
    display: r.display,
    reaction: r.reaction,
  })),
  path: script.path ? `${script.path.title}: ${script.path.reaction}` : null,
});

export type RenderRow = {
  id: string;
  characterId: string;
  name: string;
  status: ReelRender["status"];
  templateVersion: number;
  attempts: number;
  maxAttempts: number;
  failureReason: string | null;
  leaseUntil: string | null;
  durationMs: number | null;
  sizeBytes: number | null;
  eligible: boolean;
  /** Stored at a public https URL (Blob): required for publishing. */
  publicVideo: boolean;
  createdAt: string;
  renderedAt: string | null;
  publication: { id: string; status: Publication["status"] } | null;
};

export type PublicationRow = {
  id: string;
  renderId: string;
  characterId: string;
  name: string;
  status: Publication["status"];
  selectionScore: number;
  selectionReasons: string[];
  caption: string;
  attempts: number;
  lastError: string | null;
  permalink: string | null;
  mediaId: string | null;
  createdAt: string;
  approvedAt: string | null;
  publishedAt: string | null;
};

export type ReviewItem = PublicationRow & { durationMs: number | null; preview: ScriptPreview };

export type ReelDashboard = {
  templateVersion: number;
  settings: {
    mode: "MANUAL" | "APPROVAL_REQUIRED" | "AUTO_PUBLISH";
    dailyLimit: number;
    minSelectionScore: number;
    autoRenderPerDay: number;
    pausedAt: string | null;
    pausedReason: string | null;
    credentialsVerifiedAt: string | null;
    thresholds: ReelReactionThresholds;
    thresholdsOverridden: boolean;
  };
  instagram: {
    configured: boolean;
    publishingEnabled: boolean;
    apiVersion: string | null;
    /** Last 4 digits only. */
    accountHint: string | null;
  };
  publishedLast24h: number;
  renderCounts: Partial<Record<ReelRender["status"], number>>;
  publicationCounts: Partial<Record<Publication["status"], number>>;
  review: ReviewItem[];
  renderQueue: RenderRow[];
  ready: RenderRow[];
  history: PublicationRow[];
  candidates: { id: string; name: string; score: number; reasons: string[]; completedAt: string }[];
  sessions: {
    createdAt: string;
    status: "OPEN" | "COMPLETED" | "EXPIRED";
    revealed: number;
    character: { id: string; name: string; score: number; rarity: string } | null;
  }[];
};

type RenderWithRelations = ReelRender & {
  character: { name: string };
  publication: { id: string; status: Publication["status"] } | null;
};

const renderRow = (r: RenderWithRelations): RenderRow => ({
  id: r.id,
  characterId: r.characterId,
  name: r.character.name,
  status: r.status,
  templateVersion: r.templateVersion,
  attempts: r.attempts,
  maxAttempts: r.maxAttempts,
  failureReason: r.failureReason,
  leaseUntil: iso(r.leaseUntil),
  durationMs: r.durationMs,
  sizeBytes: r.sizeBytes,
  eligible: r.eligible,
  publicVideo: r.videoUrl?.startsWith("https://") ?? false,
  createdAt: r.createdAt.toISOString(),
  renderedAt: iso(r.renderedAt),
  publication: r.publication,
});

const publicationRow = (p: Publication & { character: { name: string } }): PublicationRow => ({
  id: p.id,
  renderId: p.renderId,
  characterId: p.characterId,
  name: p.character.name,
  status: p.status,
  selectionScore: p.selectionScore,
  selectionReasons: p.selectionReasons,
  caption: p.caption,
  attempts: p.attempts,
  lastError: p.lastError,
  permalink: p.permalink,
  mediaId: p.mediaId,
  createdAt: p.createdAt.toISOString(),
  approvedAt: iso(p.approvedAt),
  publishedAt: iso(p.publishedAt),
});

const relations = {
  character: { select: { name: true } },
  publication: { select: { id: true, status: true } },
} as const;

export async function reelDashboard(
  db: PrismaClient,
  instagram: InstagramConfig | null,
  now: Date
): Promise<ReelDashboard> {
  const settings = await getSettings(db);
  const thresholds = effectiveThresholds(settings.reactionThresholds);
  const [
    renderCounts,
    publicationCounts,
    publishedLast24h,
    review,
    renderQueue,
    ready,
    history,
    recentCharacters,
    sessions,
  ] = await Promise.all([
    renderSummary(db),
    publicationSummary(db),
    db.publication.count({
      where: { status: "PUBLISHED", publishedAt: { gt: new Date(now.getTime() - 86_400_000) } },
    }),
    db.publication.findMany({
      where: { status: "PENDING_REVIEW" },
      orderBy: [{ selectionScore: "desc" }, { createdAt: "asc" }],
      take: 20,
      include: { character: { select: { name: true } }, render: true },
    }),
    db.reelRender.findMany({
      where: { status: { in: ["QUEUED", "RENDERING", "FAILED", "CANCELLED"] } },
      orderBy: { updatedAt: "desc" },
      take: 30,
      include: relations,
    }),
    db.reelRender.findMany({
      where: { status: "SUCCEEDED" },
      orderBy: { renderedAt: "desc" },
      take: 20,
      include: relations,
    }),
    db.publication.findMany({
      where: { status: { not: "PENDING_REVIEW" } },
      orderBy: { updatedAt: "desc" },
      take: 30,
      include: { character: { select: { name: true } } },
    }),
    db.character.findMany({
      where: { completedAt: { not: null }, hiddenAt: null, reelRenders: { none: {} } },
      orderBy: { completedAt: "desc" },
      take: 200,
    }),
    db.generationSession.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        createdAt: true,
        status: true,
        revealed: true,
        character: {
          select: { id: true, name: true, score: true, rarity: true, completedAt: true },
        },
      },
    }),
  ]);

  const candidates = recentCharacters
    .map((c) => ({ c, scored: scoreCharacterRow(c, thresholds) }))
    .filter((x) => x.scored !== null)
    .sort((a, b) => b.scored!.score - a.scored!.score || a.c.id.localeCompare(b.c.id))
    .slice(0, 10)
    .map(({ c, scored }) => ({
      id: c.id,
      name: c.name,
      score: scored!.score,
      reasons: scored!.reasons,
      completedAt: c.completedAt!.toISOString(),
    }));

  return {
    templateVersion: REEL_TEMPLATE.version,
    settings: {
      mode: settings.mode,
      dailyLimit: settings.dailyLimit,
      minSelectionScore: settings.minSelectionScore,
      autoRenderPerDay: settings.autoRenderPerDay,
      pausedAt: iso(settings.pausedAt),
      pausedReason: settings.pausedReason,
      credentialsVerifiedAt: iso(settings.credentialsVerifiedAt),
      thresholds,
      thresholdsOverridden: settings.reactionThresholds !== null,
    },
    instagram: {
      configured: instagram !== null,
      publishingEnabled: instagram?.publishingEnabled ?? false,
      apiVersion: instagram?.apiVersion ?? null,
      accountHint: instagram ? instagram.userId.slice(-4) : null,
    },
    publishedLast24h,
    renderCounts,
    publicationCounts,
    review: review.map((p) => ({
      ...publicationRow(p),
      durationMs: p.render.durationMs,
      preview: preview(p.render.script as unknown as ReelScript),
    })),
    renderQueue: renderQueue.map(renderRow),
    ready: ready.map(renderRow),
    history: history.map(publicationRow),
    candidates,
    sessions: sessions.map((s) => ({
      createdAt: s.createdAt.toISOString(),
      status: s.status,
      revealed: s.revealed.length,
      character:
        s.status === "COMPLETED" && s.character
          ? {
              id: s.character.id,
              name: s.character.name,
              score: s.character.score,
              rarity: s.character.rarity.toLowerCase(),
            }
          : null,
    })),
  };
}

export type RenderDetail = {
  render: RenderRow & { videoUrl: string | null; requestCount: number };
  characterHidden: boolean;
  script: ReelScript;
  preview: ScriptPreview;
  publication: PublicationRow | null;
  /** Render lifecycle only: type, time and a short reason. */
  events: { seq: number; type: string; at: string; note: string | null }[];
};

export async function renderDetail(db: PrismaClient, id: string): Promise<RenderDetail | null> {
  const render = await db.reelRender.findUnique({
    where: { id },
    include: {
      character: { select: { name: true, hiddenAt: true, sessionId: true } },
      publication: { include: { character: { select: { name: true } } } },
    },
  });
  if (!render) return null;
  const events = await db.spinEvent.findMany({
    where: {
      sessionId: render.character.sessionId,
      type: { in: ["VIDEO_RENDER_REQUESTED", "VIDEO_RENDER_COMPLETED", "VIDEO_RENDER_FAILED"] },
      outcome: { path: ["renderId"], equals: id },
    },
    orderBy: { seq: "asc" },
    select: { seq: true, type: true, createdAt: true, outcome: true },
  });
  const script = render.script as unknown as ReelScript;
  return {
    render: {
      ...renderRow({
        ...render,
        publication: render.publication
          ? { id: render.publication.id, status: render.publication.status }
          : null,
      }),
      videoUrl: render.videoUrl,
      requestCount: render.requestCount,
    },
    characterHidden: render.character.hiddenAt !== null,
    script,
    preview: preview(script),
    publication: render.publication ? publicationRow(render.publication) : null,
    events: events.map((e) => {
      const o = (e.outcome ?? {}) as { reason?: unknown; attempt?: unknown; final?: unknown };
      const note =
        e.type === "VIDEO_RENDER_FAILED"
          ? `attempt ${String(o.attempt ?? "?")}${o.final ? " (final)" : ""}: ${String(o.reason ?? "").slice(0, 200)}`
          : null;
      return { seq: e.seq, type: e.type, at: e.createdAt.toISOString(), note };
    }),
  };
}
