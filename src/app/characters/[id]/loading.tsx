import { Container } from "@/components/ui/container";

export default function CharacterLoading() {
  return (
    <Container className="py-12 sm:py-16">
      <p role="status" className="sr-only">
        Loading character…
      </p>
      <div
        aria-hidden
        className="grid min-h-[28rem] overflow-hidden rounded-card border border-line bg-surface md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
      >
        <div className="aspect-square bg-surface-raised md:aspect-auto" />
        <div className="flex flex-col gap-4 p-6 sm:p-8">
          <div className="h-7 w-40 rounded-full bg-surface-raised" />
          <div className="h-12 w-3/4 rounded-control bg-surface-raised" />
          <div className="h-5 w-24 rounded-control bg-surface-raised" />
        </div>
      </div>
    </Container>
  );
}
