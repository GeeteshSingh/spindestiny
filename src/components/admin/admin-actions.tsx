"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";

/** Same-origin JSON request (admin APIs accept JSON only; see ADR-027). */
export async function send(url: string, method: string, body?: unknown) {
  try {
    const response = await fetch(url, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.ok) return { ok: true as const };
    const data = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    return { ok: false as const, message: data?.error?.message ?? "Request failed. Try again." };
  } catch {
    return { ok: false as const, message: "Connection problem. Try again." };
  }
}

const field =
  "mt-1 w-full rounded-control border border-line-strong bg-night-deep px-3 py-2 text-ink";

export function LoginForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailId = useId();
  const passwordId = useId();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    const result = await send("/api/admin/session", "POST", {
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
    });
    setBusy(false);
    if (!result.ok) return setError(result.message);
    router.replace("/admin");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-sm flex-col gap-4" noValidate>
      <div>
        <label htmlFor={emailId} className="font-bold text-ink">
          Email
        </label>
        <input
          id={emailId}
          name="email"
          type="email"
          autoComplete="username"
          required
          className={field}
        />
      </div>
      <div>
        <label htmlFor={passwordId} className="font-bold text-ink">
          Password
        </label>
        <input
          id={passwordId}
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={field}
        />
      </div>
      <p role="alert" className="min-h-6 text-sm font-bold text-danger">
        {error ?? ""}
      </p>
      <Button
        type="submit"
        size="lg"
        aria-busy={busy || undefined}
        aria-disabled={busy || undefined}
      >
        {busy ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

export function SignOutButton() {
  const router = useRouter();
  return (
    <Button
      variant="secondary"
      onClick={async () => {
        await send("/api/admin/session", "DELETE");
        router.replace("/admin/login");
        router.refresh();
      }}
    >
      Sign out
    </Button>
  );
}

/** Hide or restore a character; asks for confirmation before hiding. */
export function VisibilityButton({
  id,
  hidden,
  name,
}: {
  id: string;
  hidden: boolean;
  name: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        variant={hidden ? "secondary" : "primary"}
        aria-busy={busy || undefined}
        aria-disabled={busy || undefined}
        onClick={async () => {
          if (busy) return;
          if (!hidden && !window.confirm(`Hide "${name}" from every public page and leaderboard?`))
            return;
          setBusy(true);
          const result = await send(`/api/admin/characters/${id}/visibility`, "POST", {
            hidden: !hidden,
          });
          setBusy(false);
          if (!result.ok) return setError(result.message);
          setError(null);
          router.refresh();
        }}
      >
        {hidden ? `Restore ${name}` : `Hide ${name}`}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function DismissReportButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      onClick={async () => {
        if (busy) return;
        setBusy(true);
        await send(`/api/admin/reports/${id}/dismiss`, "POST", {});
        setBusy(false);
        router.refresh();
      }}
    >
      Dismiss report
    </Button>
  );
}

/** Public: report a character to the moderators. */
export function ReportCharacter({ id }: { id: string }) {
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");
  const selectId = useId();
  return (
    <details className="max-w-md text-sm text-ink-muted">
      <summary className="cursor-pointer underline-offset-4 hover:underline">
        Report this character
      </summary>
      {state === "sent" ? (
        <p role="status" className="mt-3">
          Thanks. A moderator will review it.
        </p>
      ) : (
        <form
          className="mt-3 flex flex-wrap items-end gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (state === "busy") return;
            setState("busy");
            const reason = new FormData(event.currentTarget).get("reason");
            const result = await send(`/api/characters/${id}/reports`, "POST", { reason });
            if (result.ok) setState("sent");
            else {
              setState("error");
              setMessage(result.message);
            }
          }}
        >
          <div>
            <label htmlFor={selectId} className="font-bold text-ink">
              Reason
            </label>
            <select id={selectId} name="reason" className={field} defaultValue="OFFENSIVE">
              <option value="OFFENSIVE">Offensive</option>
              <option value="SPAM">Spam</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <Button type="submit" variant="secondary" aria-busy={state === "busy" || undefined}>
            Send report
          </Button>
          {state === "error" ? (
            <p role="alert" className="w-full text-danger">
              {message}
            </p>
          ) : null}
        </form>
      )}
    </details>
  );
}
