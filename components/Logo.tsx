const ORANGE = "#f05a24";

/** Disc with a striped left half (vague) and a solid right half (clear). */
function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <clipPath id="br-disc">
          <circle cx="16" cy="16" r="14" />
        </clipPath>
      </defs>
      <g clipPath="url(#br-disc)" fill={ORANGE}>
        <rect x="16" y="0" width="16" height="32" />
        <rect x="0" y="3.2" width="13.6" height="4.2" />
        <rect x="0" y="9.8" width="13.6" height="4.2" />
        <rect x="0" y="16.4" width="13.6" height="4.2" />
        <rect x="0" y="23" width="13.6" height="4.2" />
      </g>
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 text-slate-900" aria-label="BriefReady">
      <Mark size={30} />
      <span className="text-[22px] font-bold leading-none tracking-[-0.055em]">briefready</span>
    </span>
  );
}
