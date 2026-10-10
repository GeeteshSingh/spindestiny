"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  CONSENT_COOKIE,
  allows,
  parseConsent,
  type ConsentCategory,
  type ConsentChoices,
} from "@/lib/consent";

const CHANGE_EVENT = "sd-consent-change";

function readCookie(): ConsentChoices | null {
  if (typeof document === "undefined") return null;
  const entry = document.cookie.split("; ").find((c) => c.startsWith(`${CONSENT_COOKIE}=`));
  return parseConsent(entry ? decodeURIComponent(entry.slice(CONSENT_COOKIE.length + 1)) : null);
}

/**
 * Current consent, read after mount (server and first client render agree: "unknown").
 * `ready` is false until the cookie has been read.
 */
export function useConsent() {
  const [state, setState] = useState<{ ready: boolean; choices: ConsentChoices | null }>({
    ready: false,
    choices: null,
  });
  useEffect(() => {
    const update = () => setState({ ready: true, choices: readCookie() });
    update();
    window.addEventListener(CHANGE_EVENT, update);
    return () => window.removeEventListener(CHANGE_EVENT, update);
  }, []);
  return state;
}

/**
 * Records a choice on the server (evidence) and sets the cookie. Withdrawing a category
 * that was granted reloads the page: a third-party script that has already run can't be
 * unloaded (React also keeps async scripts in <head>), so only a reload truly stops it.
 */
export async function saveConsent(
  choices: ConsentChoices,
  reload: () => void = () => window.location.reload()
): Promise<boolean> {
  const before = readCookie();
  try {
    const response = await fetch("/api/consent", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(choices),
    });
    if (!response.ok) return false;
    window.dispatchEvent(new Event(CHANGE_EVENT));
    if (before?.advertising === true && !choices.advertising) reload();
    return true;
  } catch {
    return false;
  }
}

/**
 * Renders optional content (e.g. an ad slot and its script) only after the visitor has
 * granted that category. Nothing is rendered while unknown, rejected or withdrawn.
 */
export function ConsentGate({
  category,
  children,
}: {
  category: ConsentCategory;
  children: ReactNode;
}) {
  const { ready, choices } = useConsent();
  return ready && allows(choices, category) ? <>{children}</> : null;
}

/**
 * Shown only when an optional category is in use and no choice has been made for the
 * current policy version. "Accept all" and "Reject non-essential" carry equal weight.
 */
export function ConsentBanner({ categories }: { categories: ConsentCategory[] }) {
  const { ready, choices } = useConsent();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const choose = useCallback(async (advertising: boolean) => {
    setBusy(true);
    setError(!(await saveConsent({ advertising })));
    setBusy(false);
  }, []);
  if (categories.length === 0 || !ready || choices !== null) return null;
  return (
    <section
      aria-labelledby="consent-title"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line-strong bg-night-deep/95 p-4 backdrop-blur"
      data-testid="consent-banner"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="max-w-[70ch]">
          <h2 id="consent-title" className="font-bold text-ink">
            Optional cookies
          </h2>
          <p className="text-sm text-ink-muted">
            We&apos;d like to show ads, which use cookies from an advertising partner. They stay off
            unless you accept. See the <Link href="/cookie-policy">cookie policy</Link>.
          </p>
          {error ? (
            <p role="alert" className="text-sm text-danger">
              Your choice couldn&apos;t be saved. Try again.
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" aria-busy={busy || undefined} onClick={() => choose(false)}>
            Reject non-essential
          </Button>
          <Button variant="secondary" aria-busy={busy || undefined} onClick={() => choose(true)}>
            Accept all
          </Button>
          <Link
            href="/privacy-choices"
            className="inline-flex min-h-11 items-center px-3 font-bold text-ink underline-offset-4 hover:underline"
          >
            Manage preferences
          </Link>
        </div>
      </div>
    </section>
  );
}

/** The persistent place to change or withdraw choices. */
export function ConsentPreferences({ categories }: { categories: ConsentCategory[] }) {
  const { ready, choices } = useConsent();
  const [status, setStatus] = useState("");
  if (categories.length === 0)
    return (
      <p data-testid="no-optional-categories">
        No optional cookies or trackers are in use, so there is nothing to choose. If that changes,
        you&apos;ll be asked first and can change your mind here at any time.
      </p>
    );
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const advertising = new FormData(event.currentTarget).get("advertising") === "on";
        setStatus((await saveConsent({ advertising })) ? "Saved." : "Couldn't save. Try again.");
      }}
    >
      <label className="flex items-start gap-3">
        <input type="checkbox" checked disabled className="mt-1" />
        <span>
          <strong className="text-ink">Strictly necessary</strong>: always on. Resuming an
          unfinished character, admin sign-in, your sound setting and this choice itself.
        </span>
      </label>
      {categories.includes("advertising") ? (
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            name="advertising"
            key={String(ready && choices?.advertising)}
            defaultChecked={ready && choices?.advertising === true}
            className="mt-1"
          />
          <span>
            <strong className="text-ink">Advertising</strong>: ads and the advertising
            partner&apos;s cookies. Off unless you turn it on.
          </span>
        </label>
      ) : null}
      <div className="flex items-center gap-3">
        <Button type="submit">Save choices</Button>
        <p role="status" className="text-sm text-ink-muted">
          {status}
        </p>
      </div>
    </form>
  );
}
