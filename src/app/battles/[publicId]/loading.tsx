import { Loader2 } from "lucide-react";
import { Container } from "@/components/ui/container";

export default function BattleLoading() {
  return (
    <Container className="py-20 text-center">
      <div className="flex flex-col items-center justify-center">
        <Loader2 className="size-10 animate-spin text-accent mb-4" />
        <h2 className="font-display text-2xl text-ink">Retrieving Combat Chronicle...</h2>
        <p className="mt-2 text-sm text-ink-muted">
          Loading the deterministic timeline from the immutable battle archive.
        </p>
      </div>
    </Container>
  );
}
