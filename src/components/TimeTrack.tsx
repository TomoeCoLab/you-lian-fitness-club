/** A visual companion to the real countdown. Never drives the training clock. */
export function TimeTrack({ seconds, duration }: { seconds: number; duration: number }) {
  const left = Math.max(0, Math.min(1, seconds / Math.max(1, duration)));
  return (
    <svg className="time-track" viewBox="0 0 400 5" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 2.5 H400" stroke="var(--rule)" strokeWidth="2" />
      <path d="M0 2.5 H400" stroke="currentColor" strokeWidth="4" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - left} />
    </svg>
  );
}
