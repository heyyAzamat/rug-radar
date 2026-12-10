export function Logo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="16" r="14" fill="none" stroke="#338ced" strokeWidth="2" opacity="0.35" />
      <circle cx="16" cy="16" r="9" fill="none" stroke="#338ced" strokeWidth="2" opacity="0.6" />
      <path d="M16 16 L16 2 A14 14 0 0 1 28.1 9 Z" fill="#338ced" opacity="0.35" />
      <line x1="16" y1="16" x2="28.1" y2="9" stroke="#efefef" strokeWidth="2" strokeLinecap="round" />
      <circle cx="21.5" cy="20.5" r="2.2" fill="#dc3c3d" />
      <circle cx="16" cy="16" r="1.8" fill="#efefef" />
    </svg>
  );
}
