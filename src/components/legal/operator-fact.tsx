/** A configured operator detail, or an honest "not yet published" marker. Never invented. */
export function OperatorFact({ value }: { value: string | null }) {
  return value ? (
    <>{value}</>
  ) : (
    <em className="text-ink-faint" data-testid="missing-operator-detail">
      not yet published (required before launch)
    </em>
  );
}
