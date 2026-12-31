import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

const poster = "/club/shore.webp";
const clamp = (value: number) => Math.max(0, Math.min(1, value));

/**
 * The film stays on the table. Only the sheet following it scrolls.
 * Use its real position rather than scrollY so notices & restored positions work.
 */
export function JournalCover({ children }: { children: ReactNode }) {
  const opening = useRef<HTMLElement>(null);
  const reel = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const playRequested = useRef(false);
  const canSeeFilm = useRef(true);
  const [unavailable, setUnavailable] = useState(false);
  const [loadFilm, setLoadFilm] = useState(false);

  const syncPlayback = useCallback(() => {
    const video = reel.current;
    if (!video) return;
    if (!playRequested.current || !canSeeFilm.current || document.hidden) {
      video.pause();
    } else if (!video.hasAttribute("src")) {
      setLoadFilm(true);
    } else {
      void video.play().catch(() => setPlaying(false));
    }
  }, []);

  // The static host can return the entire file to a Range request. WebKit
  // rejects that response on the first loop. Seek within a local copy instead.
  useEffect(() => {
    if (!loadFilm) return;
    const video = reel.current!;
    const controller = new AbortController();
    let source: string | undefined;
    async function load() {
      try {
        const response = await fetch("/club/shore.mp4", { signal: controller.signal });
        if (response.status !== 200) throw new Error("Cover film unavailable");
        const clip = await response.blob();
        if (controller.signal.aborted) return;
        source = URL.createObjectURL(clip);
        video.src = source;
        syncPlayback();
      } catch {
        if (!controller.signal.aborted) setUnavailable(true);
      }
    }
    void load();
    return () => {
      controller.abort();
      if (source) {
        video.removeAttribute("src");
        URL.revokeObjectURL(source);
      }
    };
  }, [loadFilm, syncPlayback]);

  useLayoutEffect(() => {
    const cover = opening.current!;
    const page = cover.parentElement!;
    const sheet = cover.nextElementSibling!;
    const title = cover.querySelector("h1")!;
    const heading = title.parentElement!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = -1;
    function follow() {
      frame = 0;
      const height = Math.max(cover.offsetHeight, 1);
      const edge = sheet.getBoundingClientRect().top;
      const progress = clamp(1 - edge / height);
      if (last === progress) return;
      last = progress;
      const fraction = reduced.matches ? 0 : progress;
      const ink = clamp(fraction * 2.4);
      // Keep focus and hit testing on the printed page once it covers the controls.
      const behindPage = edge <= heading.offsetTop + title.offsetTop + title.offsetHeight * .6;
      page.style.setProperty("--turn-page", fraction.toFixed(4));
      page.style.setProperty("--ink-rise", ink.toFixed(4));
      page.style.setProperty("--page-curl", Math.sin(Math.PI * clamp(fraction * 1.4)).toFixed(4));
      page.style.setProperty("--paper-fade", clamp(.16 + fraction * 5).toFixed(4));
      page.toggleAttribute("data-read", edge <= 116);
      page.toggleAttribute("data-title-hidden", ink === 1 || behindPage);
      page.toggleAttribute("data-plan-hidden", edge <= height - 54);
      page.style.setProperty("--plan-fade", clamp(1.5 - (height - edge) / 36).toFixed(3));
      page.style.setProperty("--film-edge", Math.max(0, height - edge).toFixed(1) + "px");
      const visible = edge > 10;
      if (canSeeFilm.current !== visible) {
        canSeeFilm.current = visible;
        syncPlayback();
      }
    }
    const queue = () => { if (!frame) frame = requestAnimationFrame(follow); };
    const reset = () => { last = -1; queue(); };
    follow();
    const size = new ResizeObserver(reset);
    size.observe(cover);
    size.observe(sheet);
    size.observe(title);
    reduced.addEventListener("change", reset);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", reset);
    return () => {
      size.disconnect();
      reduced.removeEventListener("change", reset);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", reset);
      cancelAnimationFrame(frame);
    };
  }, [syncPlayback]);

  // Keep the poster on reduced motion / Save-Data and where inline playback is unavailable.
  useEffect(() => {
    const video = reel.current!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    function preferPoster() {
      playRequested.current = !reduced.matches && !connection?.saveData;
      syncPlayback();
    }
    preferPoster();
    reduced.addEventListener("change", preferPoster);
    document.addEventListener("visibilitychange", syncPlayback);
    return () => {
      reduced.removeEventListener("change", preferPoster);
      document.removeEventListener("visibilitychange", syncPlayback);
      video.pause();
    };
  }, [syncPlayback]);

  return <section ref={opening} className="journal-opening" aria-label="訓練日誌封面">
    <div className="cover-film" aria-hidden="true">
      <video ref={reel} poster={poster} width={1600} height={900}
        muted loop playsInline preload="none" disablePictureInPicture
        onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => setUnavailable(true)} />
      {unavailable && <img alt="" src={poster} />}
      <div className="exposure"><i /><i /><i /><i /><i /></div>
    </div>
    {children}
    {!unavailable && <button className="cover-play" aria-label={playing ? "暫停封面影片" : "播放封面影片"}
      onClick={() => {
        playRequested.current = reel.current!.paused;
        syncPlayback();
      }}>
      {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
    </button>}
  </section>;
}
