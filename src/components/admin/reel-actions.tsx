"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { AUTO_PUBLISH_CONFIRMATION } from "@/config/publishing";
import type { ReelDashboard } from "@/lib/admin/reels-dashboard";
import { send } from "./admin-actions";

/**
 * Admin controls for the reel pipeline (Phase 14). Every action goes through the admin
 * APIs (same-origin JSON, signed-in admin, audited on the server); nothing here talks to
 * the database or Instagram directly.
 */

type Variant = "primary" | "secondary" | "ghost";

/** POSTs JSON to an admin endpoint, then refreshes the page. Optional confirmation. */
export function ApiActionButton({
  url,
  label,
  body = {},
  confirm,
  variant = "secondary",
  onDone,
}: {
  url: string;
  label: string;
  body?: unknown;
  confirm?: string;
  variant?: Variant;
  onDone?: (ok: boolean) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        variant={variant}
        aria-busy={busy || undefined}
        aria-disabled={busy || undefined}
        onClick={async () => {
          if (busy) return;
          if (confirm && !window.confirm(confirm)) return;
          setBusy(true);
          const result = await send(url, "POST", body);
          setBusy(false);
          onDone?.(result.ok);
          if (!result.ok) return setError(result.message);
          setError(null);
          router.refresh();
        }}
      >
        {busy ? "Working…" : label}
      </Button>
      {error ? (
        <span role="alert" className="text-sm text-danger">
          {error}
        </span>
      ) : null}
    </span>
  );
}

/** Shows the credential check result (account and quota) rather than just refreshing. */
export function CheckCredentialsButton() {
  const router = useRouter();
  const [state, setState] = useState<{ busy: boolean; message: string | null; ok: boolean }>({
    busy: false,
    message: null,
    ok: false,
  });
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        variant="secondary"
        aria-busy={state.busy || undefined}
        aria-disabled={state.busy || undefined}
        onClick={async () => {
          if (state.busy) return;
          setState({ busy: true, message: null, ok: false });
          try {
            const response = await fetch("/api/admin/publishing/check-credentials", {
              method: "POST",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: "{}",
            });
            const data = (await response.json().catch(() => ({}))) as {
              username?: string;
              quota?: { used: number; total: number };
              error?: { message?: string };
            };
            setState({
              busy: false,
              ok: response.ok,
              message: response.ok
                ? `Connected as @${data.username}. Published in the last 24 h: ${data.quota?.used} of ${data.quota?.total}.`
                : (data.error?.message ?? "Check failed."),
            });
          } catch {
            setState({ busy: false, ok: false, message: "Connection problem. Try again." });
          }
          router.refresh();
        }}
      >
        {state.busy ? "Checking…" : "Check Instagram credentials"}
      </Button>
      {state.message ? (
        <span
          role={state.ok ? "status" : "alert"}
          className={state.ok ? "text-sm text-ink" : "text-sm text-danger"}
        >
          {state.message}
        </span>
      ) : null}
    </span>
  );
}

const field =
  "mt-1 w-full rounded-control border border-line-strong bg-night-deep px-3 py-2 text-ink";

const THRESHOLD_FIELDS: {
  key: keyof ReelDashboard["settings"]["thresholds"];
  label: string;
  hint: string;
}[] = [
  {
    key: "weakTotal",
    label: "Weak total",
    hint: "Sum of the six stats at or below this is “extremely weak” (6–600)",
  },
  {
    key: "strongTotal",
    label: "Strong total",
    hint: "Sum at or above this counts as strong (6–600)",
  },
  { key: "lowStat", label: "Low stat", hint: "A stat at or below this is very low (1–100)" },
  { key: "highStat", label: "High stat", hint: "A stat at or above this is very high (1–100)" },
  {
    key: "balancedSpread",
    label: "Balanced spread",
    hint: "Highest minus lowest stat at or below this is “balanced”",
  },
  {
    key: "cooldownReels",
    label: "Cooldown (reels)",
    hint: "Lines used by this many recent reels are avoided",
  },
];

const MODES = [
  { value: "MANUAL", label: "Manual: videos for download only" },
  { value: "APPROVAL_REQUIRED", label: "Approval required (recommended)" },
  { value: "AUTO_PUBLISH", label: "Automatic publishing" },
] as const;

export function PublishingSettingsForm({ settings }: { settings: ReelDashboard["settings"] }) {
  const router = useRouter();
  const [mode, setMode] = useState(settings.mode);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const id = useId();
  const enablingAuto = mode === "AUTO_PUBLISH" && settings.mode !== "AUTO_PUBLISH";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const num = (name: string) => Number(form.get(name));
    const thresholds = Object.fromEntries(THRESHOLD_FIELDS.map((f) => [f.key, num(`t-${f.key}`)]));
    const changedThresholds = THRESHOLD_FIELDS.some(
      (f) => thresholds[f.key] !== settings.thresholds[f.key]
    );
    setBusy(true);
    const result = await send("/api/admin/publishing/settings", "POST", {
      mode,
      dailyLimit: num("dailyLimit"),
      minSelectionScore: num("minSelectionScore"),
      autoRenderPerDay: num("autoRenderPerDay"),
      ...(changedThresholds ? { reactionThresholds: thresholds } : {}),
      ...(enablingAuto ? { confirm: String(form.get("confirm") ?? "") } : {}),
    });
    setBusy(false);
    setMessage(
      result.ok ? { ok: true, text: "Settings saved." } : { ok: false, text: result.message }
    );
    if (result.ok) router.refresh();
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-6"
      aria-labelledby={`${id}-title`}
      noValidate
    >
      <h3 id={`${id}-title`} className="sr-only">
        Publishing settings
      </h3>
      <fieldset>
        <legend className="font-bold text-ink">Publishing mode</legend>
        <div className="mt-2 flex flex-col gap-2">
          {MODES.map((m) => (
            <label key={m.value} className="flex items-center gap-2 text-ink">
              <input
                type="radio"
                name="mode"
                value={m.value}
                checked={mode === m.value}
                onChange={() => setMode(m.value)}
              />
              {m.label}
            </label>
          ))}
        </div>
        {enablingAuto ? (
          <div className="mt-3 rounded-control border border-danger p-3">
            <label htmlFor={`${id}-confirm`} className="font-bold text-ink">
              Type “{AUTO_PUBLISH_CONFIRMATION}” to confirm
            </label>
            <p className="text-sm text-ink-muted">
              Selected reels will then be published without review. You can switch back at any time.
            </p>
            <input id={`${id}-confirm`} name="confirm" autoComplete="off" className={field} />
          </div>
        ) : null}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="text-ink">
          <span className="font-bold">Daily limit</span>
          <input
            name="dailyLimit"
            type="number"
            min={0}
            max={25}
            defaultValue={settings.dailyLimit}
            className={field}
          />
          <span className="text-sm text-ink-muted">Reels per rolling 24 h (0–25)</span>
        </label>
        <label className="text-ink">
          <span className="font-bold">Selection threshold</span>
          <input
            name="minSelectionScore"
            type="number"
            min={0}
            max={100}
            defaultValue={settings.minSelectionScore}
            className={field}
          />
          <span className="text-sm text-ink-muted">Minimum score to queue (0–100)</span>
        </label>
        <label className="text-ink">
          <span className="font-bold">Auto-render per day</span>
          <input
            name="autoRenderPerDay"
            type="number"
            min={0}
            max={20}
            defaultValue={settings.autoRenderPerDay}
            className={field}
          />
          <span className="text-sm text-ink-muted">0 turns it off</span>
        </label>
      </div>
      <fieldset>
        <legend className="font-bold text-ink">
          Reaction thresholds {settings.thresholdsOverridden ? "(customised)" : "(defaults)"}
        </legend>
        <p className="text-sm text-ink-muted">
          Apply to reels requested after saving; existing videos don&apos;t change.
        </p>
        <div className="mt-2 grid gap-4 sm:grid-cols-3">
          {THRESHOLD_FIELDS.map((f) => (
            <label key={f.key} className="text-ink">
              <span className="font-bold">{f.label}</span>
              <input
                name={`t-${f.key}`}
                type="number"
                defaultValue={settings.thresholds[f.key]}
                className={field}
              />
              <span className="text-sm text-ink-muted">{f.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" aria-busy={busy || undefined} aria-disabled={busy || undefined}>
          {busy ? "Saving…" : "Save settings"}
        </Button>
        {settings.thresholdsOverridden ? (
          <ApiActionButton
            url="/api/admin/publishing/settings"
            body={{ reactionThresholds: null }}
            label="Restore default thresholds"
            variant="ghost"
          />
        ) : null}
      </div>
      <p
        role={message?.ok === false ? "alert" : "status"}
        className={
          message?.ok === false
            ? "min-h-6 text-sm font-bold text-danger"
            : "min-h-6 text-sm text-ink"
        }
      >
        {message?.text ?? ""}
      </p>
    </form>
  );
}
