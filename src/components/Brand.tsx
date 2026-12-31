/** Two open running lanes. The finish mark doubles as the date stamp. */
export function ClubMark({ className = "" }: { className?: string }) {
  return (
    <svg className={"club-mark " + className} viewBox="0 0 62 48" fill="none" aria-hidden="true">
      <g transform="rotate(-24 31 24)">
        <path d="M40 7H22a17 17 0 0 0 0 34h18a17 17 0 0 0 16.7-20" stroke="currentColor" strokeWidth="4.3" />
        <path d="M47 16a10 10 0 0 0-7-3H22a11 11 0 0 0 0 22h18a11 11 0 0 0 10.7-13" stroke="currentColor" strokeWidth="3.2" />
        <circle cx="52.7" cy="12.5" r="4.6" fill="var(--clay)" />
      </g>
    </svg>
  );
}

export function Brand({ onHome }: { onHome?: () => void }) {
  return (
    <a className="brand" href="/" aria-label="有練 YOU LIAN 首頁" onClick={(event) => {
      if (onHome && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        onHome();
      }
    }}>
      <ClubMark />
      <span className="wordmark"><strong>有練</strong><span lang="en">YOU LIAN</span></span>
    </a>
  );
}
