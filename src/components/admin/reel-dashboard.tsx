import Link from "next/link";
import type { ReactNode } from "react";
import type {
  PublicationRow,
  ReelDashboard,
  RenderDetail,
  RenderRow,
  ScriptPreview,
} from "@/lib/admin/reels-dashboard";
import { ApiActionButton, CheckCredentialsButton, PublishingSettingsForm } from "./reel-actions";

/**
 * Admin reel dashboard views (Phase 14). Presentational: the pages load the data after
 * `requireAdmin()` and pass it in. Actions are client buttons calling the admin APIs.
 */

/** Admin-only video route (streams local files, redirects to Blob). */
export const videoPath = (renderId: string) => `/api/admin/reels/${renderId}/video`;

const when = (iso: string | null) => (iso ? `${iso.slice(0, 16).replace("T", " ")} UTC` : "—");
const seconds = (ms: number | null) => (ms === null ? "—" : `${(ms / 1000).toFixed(1)} s`);
const megabytes = (bytes: number | null) =>
  bytes === null ? "—" : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const label = (status: string) => status.toLowerCase().replace(/_/g, " ");

function Section({
  title,
  id,
  children,
  intro,
}: {
  title: string;
  id: string;
  children: ReactNode;
  intro?: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="font-display text-2xl font-bold text-ink">
        {title}
      </h2>
      {intro ? <p className="mt-1 max-w-3xl text-ink-muted">{intro}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Card({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <li data-testid={testId} className="rounded-card border border-line bg-surface p-4">
      {children}
    </li>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-ink-muted">{children}</p>;
}

function Video({ renderId, name }: { renderId: string; name: string }) {
  return (
    <div className="flex flex-col gap-2">
      <video
        controls
        preload="metadata"
        src={videoPath(renderId)}
        className="aspect-[9/16] w-48 rounded-control bg-night-deep"
        aria-label={`Reel for ${name}`}
      />
      <a
        href={`${videoPath(renderId)}?download=1`}
        className="text-sm font-bold text-hero underline-offset-4 hover:underline"
        download
      >
        Download MP4
      </a>
    </div>
  );
}

export function ReactionPreview({ preview }: { preview: ScriptPreview }) {
  return (
    <details className="text-sm text-ink-muted">
      <summary className="cursor-pointer font-bold text-ink">Reaction text</summary>
      <p className="mt-2">
        <span className="font-bold text-ink">Hook:</span> {preview.hook}
      </p>
      <ol className="mt-2 list-decimal pl-5">
        {preview.reveals.map((r) => (
          <li key={r.wheelLabel}>
            <span className="text-ink">
              {r.wheelLabel}: {r.display}
            </span>{" "}
            “{r.reaction}”
          </li>
        ))}
      </ol>
      {preview.path ? <p className="mt-2">{preview.path}</p> : null}
      <p className="mt-2">
        <span className="font-bold text-ink">Verdict:</span> {preview.verdict.join(" / ")}
      </p>
    </details>
  );
}

function PublicationActions({ p }: { p: PublicationRow }) {
  const base = `/api/admin/publications/${p.id}`;
  return (
    <div className="flex flex-wrap gap-2">
      {p.status === "PENDING_REVIEW" ? (
        <>
          <ApiActionButton url={`${base}/approve`} label="Approve" variant="primary" />
          <ApiActionButton
            url={`${base}/reject`}
            label="Reject"
            confirm={`Reject the reel for ${p.name}? It won't be proposed again.`}
          />
        </>
      ) : null}
      {p.status === "FAILED" ? (
        <ApiActionButton url={`${base}/retry`} label="Retry publishing" />
      ) : null}
      {["PENDING_REVIEW", "APPROVED", "UPLOAD_PENDING", "PROCESSING"].includes(p.status) ? (
        <ApiActionButton
          url={`${base}/cancel`}
          label="Cancel"
          variant="ghost"
          confirm={`Cancel publishing the reel for ${p.name}?`}
        />
      ) : null}
    </div>
  );
}

function RenderActions({ r }: { r: RenderRow }) {
  return (
    <div className="flex flex-wrap gap-2">
      {r.status === "FAILED" || r.status === "CANCELLED" ? (
        <ApiActionButton url={`/api/admin/reels/${r.id}/retry`} label="Retry render" />
      ) : null}
      {r.status === "QUEUED" || r.status === "RENDERING" ? (
        <ApiActionButton
          url={`/api/admin/reels/${r.id}/cancel`}
          label="Cancel render"
          variant="ghost"
        />
      ) : null}
    </div>
  );
}

function StatusLine({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="text-sm text-ink-muted">{k}</dt>
          <dd className="font-bold text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ReelDashboardView({ data }: { data: ReelDashboard }) {
  const s = data.settings;
  const ig = data.instagram;
  const publishingState = s.pausedAt
    ? `Paused since ${when(s.pausedAt)} (${s.pausedReason ?? "no reason"})`
    : s.mode === "MANUAL"
      ? "Off (manual mode)"
      : !ig.configured
        ? "Not connected (no Instagram credentials)"
        : !ig.publishingEnabled
          ? "Disabled in this environment (INSTAGRAM_PUBLISHING_ENABLED)"
          : "Active";
  return (
    <>
      <h1 className="font-display text-4xl font-bold text-ink">Reels</h1>
      <p className="mt-2 max-w-3xl text-ink-muted">
        Videos are rendered from recorded spin events by the separate worker. Nothing is published
        to Instagram without approval unless automatic publishing is switched on.
      </p>

      <Section title="Publishing status" id="status">
        <StatusLine
          items={[
            [
              "Publishing",
              <span key="p" data-testid="publishing-state">
                {publishingState}
              </span>,
            ],
            ["Mode", label(s.mode)],
            ["Published (last 24 h)", `${data.publishedLast24h} of ${s.dailyLimit}`],
            [
              "Instagram account",
              ig.configured ? `…${ig.accountHint} (API ${ig.apiVersion})` : "Not configured",
            ],
            ["Credentials verified", when(s.credentialsVerifiedAt)],
            ["Template version", `v${data.templateVersion}`],
            [
              "Renders",
              Object.entries(data.renderCounts)
                .map(([k, v]) => `${label(k)} ${v}`)
                .join(", ") || "none",
            ],
            [
              "Publications",
              Object.entries(data.publicationCounts)
                .map(([k, v]) => `${label(k)} ${v}`)
                .join(", ") || "none",
            ],
          ]}
        />
        <div className="mt-4 flex flex-wrap gap-3">
          <CheckCredentialsButton />
          {s.pausedAt ? (
            <ApiActionButton
              url="/api/admin/publishing/resume"
              label="Resume publishing"
              variant="primary"
            />
          ) : (
            <ApiActionButton
              url="/api/admin/publishing/pause"
              label="Pause all publishing"
              confirm="Stop all Instagram publishing until you resume it?"
            />
          )}
        </div>
      </Section>

      <Section
        title="Review queue"
        id="review"
        intro="Selected reels waiting for a decision. Approving queues the reel for upload; nothing goes live until Instagram confirms it."
      >
        {data.review.length === 0 ? (
          <Empty>No reels are waiting for review.</Empty>
        ) : (
          <ul className="flex flex-col gap-4" data-testid="review-queue">
            {data.review.map((p) => (
              <Card key={p.id} testId="review-item">
                <div className="flex flex-wrap gap-6">
                  <Video renderId={p.renderId} name={p.name} />
                  <div className="flex min-w-64 flex-1 flex-col gap-3">
                    <p className="font-bold text-ink">
                      <Link
                        href={`/admin/reels/${p.renderId}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {p.name}
                      </Link>{" "}
                      <span className="text-ink-muted">
                        · score {p.selectionScore} · {seconds(p.durationMs)}
                      </span>
                    </p>
                    <p className="text-sm text-ink-muted">{p.selectionReasons.join(", ")}</p>
                    <p className="whitespace-pre-line rounded-control border border-line bg-night-deep p-3 text-sm text-ink">
                      {p.caption}
                    </p>
                    <ReactionPreview preview={p.preview} />
                    <PublicationActions p={p} />
                  </div>
                </div>
              </Card>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Render queue and failures" id="renders">
        {data.renderQueue.length === 0 ? (
          <Empty>No queued or failed renders.</Empty>
        ) : (
          <ul className="flex flex-col gap-3" data-testid="render-queue">
            {data.renderQueue.map((r) => (
              <Card key={r.id} testId="render-item">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="font-bold text-ink">
                      <Link
                        href={`/admin/reels/${r.id}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {r.name}
                      </Link>{" "}
                      <span className="text-ink-muted">
                        · {label(r.status)} · attempt {r.attempts} of {r.maxAttempts}
                      </span>
                    </p>
                    <p className="text-sm text-ink-muted">
                      Requested {when(r.createdAt)}
                      {r.leaseUntil && r.status === "RENDERING"
                        ? ` · worker lease until ${when(r.leaseUntil)}`
                        : ""}
                    </p>
                    {r.failureReason ? (
                      <p className="mt-1 text-sm text-danger">Last error: {r.failureReason}</p>
                    ) : null}
                  </div>
                  <RenderActions r={r} />
                </div>
              </Card>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Rendered videos" id="ready">
        {data.ready.length === 0 ? (
          <Empty>No rendered videos yet.</Empty>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="ready-videos">
            {data.ready.map((r) => (
              <Card key={r.id}>
                <Video renderId={r.id} name={r.name} />
                <p className="mt-2 font-bold text-ink">
                  <Link
                    href={`/admin/reels/${r.id}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {r.name}
                  </Link>
                </p>
                <p className="text-sm text-ink-muted">
                  {seconds(r.durationMs)} · {megabytes(r.sizeBytes)} ·{" "}
                  {r.eligible ? "publishable" : "not publishable"}
                  {r.publication ? ` · ${label(r.publication.status)}` : ""}
                  {r.publicVideo ? "" : " · stored locally (download only)"}
                </p>
                {!r.publication &&
                r.eligible &&
                r.publicVideo &&
                data.settings.mode !== "MANUAL" ? (
                  <div className="mt-2">
                    <ApiActionButton
                      url="/api/admin/publications"
                      body={{ renderId: r.id }}
                      label="Send to review"
                    />
                  </div>
                ) : null}
              </Card>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Publication history" id="history">
        {data.history.length === 0 ? (
          <Empty>Nothing has been approved or published yet.</Empty>
        ) : (
          <ul className="flex flex-col gap-3" data-testid="publication-history">
            {data.history.map((p) => (
              <Card key={p.id}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="font-bold text-ink">
                      {p.name} <span className="text-ink-muted">· {label(p.status)}</span>
                    </p>
                    <p className="text-sm text-ink-muted">
                      Approved {when(p.approvedAt)} · published {when(p.publishedAt)} · upload
                      attempts {p.attempts}
                    </p>
                    {p.permalink ? (
                      <a
                        href={p.permalink}
                        className="text-sm font-bold text-hero underline-offset-4 hover:underline"
                        rel="noreferrer noopener"
                        target="_blank"
                      >
                        View on Instagram
                      </a>
                    ) : null}
                    {p.lastError ? (
                      <p className="mt-1 text-sm text-danger">Last error: {p.lastError}</p>
                    ) : null}
                  </div>
                  <PublicationActions p={p} />
                </div>
              </Card>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="Interesting characters"
        id="candidates"
        intro="Recent characters without a reel, ranked by the selection score."
      >
        {data.candidates.length === 0 ? (
          <Empty>No new characters without a reel.</Empty>
        ) : (
          <ul className="flex flex-col gap-3" data-testid="candidates">
            {data.candidates.map((c) => (
              <Card key={c.id}>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-bold text-ink">
                      <Link
                        href={`/characters/${c.id}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {c.name}
                      </Link>{" "}
                      <span className="text-ink-muted">· score {c.score}</span>
                    </p>
                    <p className="text-sm text-ink-muted">
                      {c.reasons.join(", ") || "no standout features"}
                    </p>
                  </div>
                  <ApiActionButton
                    url="/api/admin/reels"
                    body={{ characterId: c.id }}
                    label="Make reel"
                  />
                </div>
              </Card>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="Recent sessions"
        id="sessions"
        intro="The latest generation sessions. Visitors aren't identified."
      >
        <table className="w-full text-left text-sm" data-testid="sessions">
          <thead className="text-ink-muted">
            <tr>
              <th scope="col" className="py-2 pr-4">
                Started
              </th>
              <th scope="col" className="py-2 pr-4">
                Status
              </th>
              <th scope="col" className="py-2 pr-4">
                Wheels
              </th>
              <th scope="col" className="py-2">
                Character
              </th>
            </tr>
          </thead>
          <tbody className="text-ink">
            {data.sessions.map((s, i) => (
              <tr key={i} className="border-t border-line">
                <td className="py-2 pr-4">{when(s.createdAt)}</td>
                <td className="py-2 pr-4">{label(s.status)}</td>
                <td className="py-2 pr-4">{s.revealed} of 11</td>
                <td className="py-2">
                  {s.character ? (
                    <Link
                      href={`/characters/${s.character.id}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {s.character.name} ({s.character.rarity}, {s.character.score})
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="Settings" id="settings">
        <PublishingSettingsForm settings={data.settings} />
      </Section>
    </>
  );
}

export function RenderDetailView({ detail }: { detail: RenderDetail }) {
  const r = detail.render;
  const p = detail.publication;
  return (
    <>
      <p>
        <Link
          href="/admin/reels"
          className="text-sm font-bold text-hero underline-offset-4 hover:underline"
        >
          ← All reels
        </Link>
      </p>
      <h1 className="mt-2 font-display text-4xl font-bold text-ink">Reel: {r.name}</h1>
      <div className="mt-6 flex flex-wrap gap-8">
        {r.status === "SUCCEEDED" ? <Video renderId={r.id} name={r.name} /> : null}
        <div className="flex min-w-64 flex-1 flex-col gap-4">
          <StatusLine
            items={[
              ["Render", label(r.status)],
              ["Template", `v${r.templateVersion} (${detail.script.pace})`],
              ["Attempts", `${r.attempts} of ${r.maxAttempts} (request ${r.requestCount})`],
              ["Length / size", `${seconds(r.durationMs)} / ${megabytes(r.sizeBytes)}`],
              [
                "Publishable",
                r.eligible ? "yes" : detail.characterHidden ? "no (character hidden)" : "no",
              ],
              ["Rendered", when(r.renderedAt)],
            ]}
          />
          {r.failureReason ? <p className="text-danger">Last error: {r.failureReason}</p> : null}
          <RenderActions r={r} />
          <ReactionPreview preview={detail.preview} />
        </div>
      </div>

      <Section title="Publication" id="publication">
        {p ? (
          <div className="flex flex-col gap-2">
            <p className="text-ink">
              <span className="font-bold">{label(p.status)}</span> · score {p.selectionScore} ·
              upload attempts {p.attempts}
            </p>
            <p className="text-sm text-ink-muted">{p.selectionReasons.join(", ")}</p>
            <p className="whitespace-pre-line rounded-control border border-line bg-night-deep p-3 text-sm text-ink">
              {p.caption}
            </p>
            {p.mediaId ? (
              <p className="text-sm text-ink-muted">Instagram media id {p.mediaId}</p>
            ) : null}
            {p.permalink ? (
              <a
                href={p.permalink}
                className="font-bold text-hero underline-offset-4 hover:underline"
                rel="noreferrer noopener"
                target="_blank"
              >
                View on Instagram
              </a>
            ) : null}
            {p.lastError ? <p className="text-sm text-danger">Last error: {p.lastError}</p> : null}
            <PublicationActions p={p} />
          </div>
        ) : (
          <Empty>Not queued for publishing.</Empty>
        )}
      </Section>

      <Section
        title="Render history"
        id="events"
        intro="Recorded render events for this video (diagnostics)."
      >
        {detail.events.length === 0 ? (
          <Empty>No render events recorded.</Empty>
        ) : (
          <ol className="flex flex-col gap-1 text-sm" data-testid="render-events">
            {detail.events.map((e) => (
              <li key={e.seq} className="text-ink">
                {when(e.at)} · {label(e.type.replace("VIDEO_RENDER_", ""))}
                {e.note ? <span className="text-ink-muted"> · {e.note}</span> : null}
              </li>
            ))}
          </ol>
        )}
      </Section>
    </>
  );
}
