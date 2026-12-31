/** All lettering is drawn as paths in scripts/build-brand.mjs. */
export function ClubMark({ className = "" }: { className?: string }) {
  return <img src="/brand/mark.svg" className={"club-mark " + className} width={124} height={100} alt="" />;
}

export function Brand({ onHome }: { onHome?: () => void }) {
  return (
    <a className="brand" href="/" aria-label="有練 YOU LIAN 首頁" onClick={(event) => {
      if (onHome && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        onHome();
      }
    }}>
      <img className="wordmark" src="/brand/wordmark.svg" width={395} height={100} alt="有練 YOU LIAN" />
    </a>
  );
}
