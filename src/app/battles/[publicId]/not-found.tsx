import Link from "next/link";
import { Swords } from "lucide-react";
import { Container } from "@/components/ui/container";
import { buttonClasses } from "@/components/ui/button";

export default function BattleNotFound() {
  return (
    <Container className="py-24 text-center">
      <div className="mx-auto flex size-16 items-center justify-center rounded-full border border-line-strong bg-surface-raised text-ink-muted mb-4 shadow-lg">
        <Swords className="size-8" />
      </div>
      <h1 className="font-display text-4xl text-ink">Battle Not Found</h1>
      <p className="mt-3 text-base text-ink-muted max-w-md mx-auto">
        No record of this duel exists in the chronicle. The combatants may not have met, or the archive record has vanished into myth.
      </p>
      <div className="mt-8 flex justify-center gap-4">
        <Link href="/arena" className={buttonClasses({ variant: "primary", size: "lg" })}>
          Enter the Battle Arena
        </Link>
        <Link href="/leaderboards" className={buttonClasses({ variant: "secondary", size: "lg" })}>
          View Hall of Champions
        </Link>
      </div>
    </Container>
  );
}
