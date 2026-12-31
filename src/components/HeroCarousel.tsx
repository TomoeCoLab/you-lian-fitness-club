import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { ClubPhoto, clubPhotos, Credit } from "./ClubPhoto";

const slides = ["yuandong", "mukogawa", "tokyo", "hiyoshi"] as const;

export function HeroCarousel() {
  const [index, setIndex] = useState(0);
  const [play, setPlay] = useState(false);
  const [hovered, setHovered] = useState(false);
  const name = slides[index];

  useEffect(() => {
    if (!play || hovered) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") setIndex(current => (current + 1) % slides.length);
    }, 9000);
    return () => window.clearInterval(interval);
  }, [play, hovered]);

  function select(index: number) {
    setIndex((index + slides.length) % slides.length);
    setPlay(false);
  }

  return (
    <figure className="photo-journal" aria-roledescription="輪播" aria-label="YOU LIAN 訓練影像">
      <div onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
        <ClubPhoto key={name} name={name} sizes="(max-width: 760px) 100vw, (max-width: 1440px) 42vw, 535px" priority />
      </div>
      <figcaption>
        <span aria-live={play ? "off" : "polite"}>{clubPhotos[name].title} <Credit name={name} /></span>
        <div className="photo-controls">
          <button onClick={() => setPlay(value => !value)} aria-pressed={play}>{play ? "暫停換圖" : "自動換圖"}</button>
          <button onClick={() => select(index - 1)} aria-label="上一張訓練照片"><ChevronLeft size={17} /></button>
          <select value={index} aria-label="選擇訓練照片" onChange={event => select(Number(event.target.value))}>
            {slides.map((id, i) => <option key={id} value={i}>{i + 1} / {slides.length}</option>)}
          </select>
          <button onClick={() => select(index + 1)} aria-label="下一張訓練照片"><ChevronRight size={17} /></button>
        </div>
      </figcaption>
    </figure>
  );
}
