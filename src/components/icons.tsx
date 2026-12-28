/* Icons with moving parts. Everything static comes from lucide-react. */
const base = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

/** Two link halves that sit apart and click together. */
export function LinkIcon() {
  return <svg {...base} className="i-link">
    <path className="i-link-a" d="M9 17H7A5 5 0 0 1 7 7h2" />
    <path className="i-link-b" d="M15 7h2a5 5 0 1 1 0 10h-2" />
    <path className="i-link-bar" d="M8 12h8" />
  </svg>;
}

export function OnAirIcon({ size = 18 }: { size?: number }) {
  return <svg {...base} width={size} height={size} className="i-air">
    <circle cx="12" cy="12" r="2" fill="currentColor" />
    <path className="i-air-1" d="M8.5 15.5a5 5 0 0 1 0-7M15.5 8.500a5 5 0 0 1 0 7" />
    <path className="i-air-2" d="M5.3 18.700a9.5 9.5 0 0 1 0-13.400M18.7 5.300a9.5 9.5 0 0 1 0 13.4" />
  </svg>;
}

/** The slash draws itself when `muted` turns on. */
export function SpeakerIcon({ muted, size = 18 }: { muted: boolean; size?: number }) {
  return <svg {...base} width={size} height={size} className={`i-speaker ${muted ? 'is-muted' : ''}`}>
    <path d="M11 5 6.5 9H3v6h3.500L11 19z" />
    <path className="i-speaker-wave" d="M15.5 9a4 4 0 0 1 0 6M18.5 6.500a8 8 0 0 1 0 11" />
    <path className="i-speaker-slash" pathLength={1} d="M3.5 3.500l17 17" />
  </svg>;
}
