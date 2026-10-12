import type { Metadata } from "next";
import Link from "next/link";
import { VisibilityButton } from "@/components/admin/admin-actions";
import { Button } from "@/components/ui/button";
import { recentCharacters } from "@/lib/admin/service";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Characters" };

export default async function AdminCharactersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = (await searchParams).q;
  const q = typeof raw === "string" ? raw.slice(0, 80) : undefined;
  const rows = await recentCharacters(getDb(), q);
  return (
    <>
      <h1 className="font-display text-4xl font-bold text-ink">Characters</h1>
      <form className="mt-6 flex flex-wrap items-end gap-3" role="search">
        <div>
          <label htmlFor="q" className="font-bold text-ink">
            Find by id, character or player name
          </label>
          <input
            id="q"
            name="q"
            defaultValue={q}
            className="mt-1 w-72 max-w-full rounded-control border border-line-strong bg-night-deep px-3 py-2 text-ink"
          />
        </div>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      <ul className="mt-6 flex flex-col gap-3" data-testid="admin-characters">
        {rows.length === 0 ? (
          <li className="text-ink-muted">No completed characters found.</li>
        ) : null}
        {rows.map((c) => (
          <li
            key={c.id}
            data-character-id={c.id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-line bg-surface p-4"
          >
            <div>
              <p className="font-bold text-ink">
                {c.hiddenAt ? (
                  c.name
                ) : (
                  <Link href={`/characters/${c.id}`} className="underline-offset-4 hover:underline">
                    {c.name}
                  </Link>
                )}
              </p>
              <p className="text-sm text-ink-muted">
                {c.playerName ? `by ${c.playerName} · ` : ""}
                {c.id} · {c.alignment.toLowerCase()} · score {c.score} ·{" "}
                {c.completedAt ? formatDate(c.completedAt.toISOString()) : ""}
                {c.hiddenAt ? " · hidden" : ""}
                {c._count.reports > 0 ? ` · ${c._count.reports} open report(s)` : ""}
              </p>
            </div>
            <VisibilityButton id={c.id} hidden={c.hiddenAt !== null} name={c.name} />
          </li>
        ))}
      </ul>
    </>
  );
}
