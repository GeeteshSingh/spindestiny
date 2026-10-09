import { Container } from "@/components/ui/container";

export default function Loading() {
  return (
    <Container className="py-16" aria-busy="true">
      <p role="status" className="sr-only">
        Loading page
      </p>
      <div aria-hidden className="space-y-4">
        <div className="h-12 w-2/3 max-w-lg rounded-control bg-surface motion-safe:animate-pulse" />
        <div className="h-5 w-full max-w-xl rounded bg-surface motion-safe:animate-pulse" />
        <div className="h-5 w-5/6 max-w-lg rounded bg-surface motion-safe:animate-pulse" />
        <div className="mt-8 h-64 rounded-card bg-surface motion-safe:animate-pulse" />
      </div>
    </Container>
  );
}
