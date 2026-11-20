/** The small coral wave after a section label. Decoration only. */
export function WaveMark({ className }: { className?: string }) {
  return (
    <svg width="30" height="10" viewBox="0 0 30 10" aria-hidden="true" className={className}>
      <path d="M1 6 Q5 1 9 6 T17 6 T25 6 T33 6" stroke="var(--terracotta)" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}
