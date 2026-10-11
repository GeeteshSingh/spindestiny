/** A configured operator detail, or an honest "to be confirmed" marker. Never invented. */
export function OperatorFact({ value }: { value: string | null }) {
  return value ? (
    <>{value}</>
  ) : (
    <em className="text-ink-faint" data-testid="missing-operator-detail">
      to be confirmed
    </em>
  );
}
