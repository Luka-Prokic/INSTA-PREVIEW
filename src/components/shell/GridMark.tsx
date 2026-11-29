/** Project mark: 3x3 profile grid (same geometry as Lucide `layout-grid`). */
export function GridMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect x="3" y="3" width="5" height="5" rx="1" fill="currentColor" />
      <rect x="9.5" y="3" width="5" height="5" rx="1" fill="currentColor" />
      <rect x="16" y="3" width="5" height="5" rx="1" fill="currentColor" />
      <rect x="3" y="9.5" width="5" height="5" rx="1" fill="currentColor" />
      <rect x="9.5" y="9.5" width="5" height="5" rx="1" fill="currentColor" opacity="0.45" />
      <rect x="16" y="9.5" width="5" height="5" rx="1" fill="currentColor" />
      <rect x="3" y="16" width="5" height="5" rx="1" fill="currentColor" />
      <rect x="9.5" y="16" width="5" height="5" rx="1" fill="currentColor" />
      <rect x="16" y="16" width="5" height="5" rx="1" fill="currentColor" />
    </svg>
  );
}
