/** Two overlapping discs: a solid token and its radar ring. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <circle cx="27" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="27" cy="12" r="3" fill="currentColor" />
    </svg>
  );
}

export function Arrow({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d="M7 17 17 7M8 7h9v9" />
    </svg>
  );
}
