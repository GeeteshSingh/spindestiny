"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { CONTACT_TOPICS } from "@/lib/contact/topics";

const field =
  "mt-1 w-full rounded-control border border-line-strong bg-night-deep px-3 py-2 text-ink";

/** Contact form. Input is sent as JSON and shown back only as plain React text. */
export function ContactForm() {
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const ids = { name: useId(), email: useId(), topic: useId(), message: useId(), ack: useId() };

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "busy") return;
    const form = new FormData(event.currentTarget);
    setState("busy");
    setError(null);
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(form.get("name") ?? ""),
          email: String(form.get("email") ?? ""),
          topic: String(form.get("topic") ?? ""),
          message: String(form.get("message") ?? ""),
          acknowledged: form.get("acknowledged") === "on",
          website: String(form.get("website") ?? ""),
        }),
      });
      if (response.ok) return setState("sent");
      const data = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setError(data?.error?.message ?? "Your message couldn't be sent. Try again later.");
    } catch {
      setError("Connection problem. Try again.");
    }
    setState("idle");
  }

  if (state === "sent")
    return (
      <p role="status" className="font-bold text-ink" data-testid="contact-sent">
        Thanks, your message has been sent. We&apos;ll reply to the email address you gave.
      </p>
    );

  return (
    <form onSubmit={onSubmit} className="flex max-w-xl flex-col gap-4" noValidate>
      <div>
        <label htmlFor={ids.name} className="font-bold text-ink">
          Name <span className="font-normal text-ink-muted">(optional)</span>
        </label>
        <input id={ids.name} name="name" maxLength={100} autoComplete="name" className={field} />
      </div>
      <div>
        <label htmlFor={ids.email} className="font-bold text-ink">
          Email for our reply
        </label>
        <input
          id={ids.email}
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          className={field}
        />
      </div>
      <div>
        <label htmlFor={ids.topic} className="font-bold text-ink">
          Topic
        </label>
        <select id={ids.topic} name="topic" className={field} defaultValue="support">
          {Object.entries(CONTACT_TOPICS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={ids.message} className="font-bold text-ink">
          Message
        </label>
        <textarea
          id={ids.message}
          name="message"
          required
          minLength={10}
          maxLength={4000}
          rows={6}
          className={field}
        />
      </div>
      {/* Honeypot for bots: hidden from people and assistive technology. */}
      <div aria-hidden className="hidden">
        <label>
          Website
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <label htmlFor={ids.ack} className="flex items-start gap-3 text-ink-muted">
        <input id={ids.ack} name="acknowledged" type="checkbox" required className="mt-1" />
        <span>
          I&apos;ve read the <Link href="/privacy-policy">privacy policy</Link> and understand my
          message and email address are sent by email to the site operator to answer me.
        </span>
      </label>
      <p role="alert" className="min-h-6 text-sm font-bold text-danger">
        {error ?? ""}
      </p>
      <Button type="submit" size="lg" aria-busy={state === "busy" || undefined}>
        {state === "busy" ? "Sending…" : "Send message"}
      </Button>
    </form>
  );
}
