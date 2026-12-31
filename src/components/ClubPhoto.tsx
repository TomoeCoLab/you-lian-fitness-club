import { useState } from "react";

export const clubPhotos = {
  gym: { title: "場館晨光", alt: "挑高的球場灑進一片晨光，運動者在紅黃地板交界向一側伸展", height: 2844, credit: "Artem Podrez" },
  bell: { title: "一只啞鈴", alt: "啞鈴在地墊上投下長長的影子", height: 1067, credit: "Hebert Santos" },
  plate: { title: "重量片與日光", alt: "一片槓片和一只啞鈴放在斜照的陽光下", height: 2404, credit: "Anete Lusina" },
  lift: { title: "舉重練習", alt: "訓練者把槓鈴扛上肩，屈膝下蹲", height: 2409, credit: "Leon Mart" },
  reach: { title: "握住重量", alt: "一束側光照亮握著啞鈴的手掌與前臂", height: 2400, credit: "Dishant Babariya" },
  bend: { title: "熱身時間", alt: "陽光下，訓練者在水泥牆邊俯身伸展", height: 2400, credit: "KoolShooters" },
};
export type PhotoName = keyof typeof clubPhotos;

/** Club photography only. Instructional diagrams always keep their original framing. */
export function ClubPhoto({ name, sizes, priority = false }: { name: PhotoName; sizes: string; priority?: boolean }) {
  const [status, setStatus] = useState<"ready" | "failed">();
  const photo = clubPhotos[name];
  return (
    <div className="club-photo" data-photo={name} data-status={status}>
      {status === "failed"
        ? <span>{photo.alt}</span>
        : <img src={`/club/${name}-640.webp`} width={1600} height={photo.height}
            srcSet={`/club/${name}-640.webp 640w, /club/${name}-1600.webp 1600w`} sizes={sizes}
            loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"}
            decoding="async" alt={photo.alt} onLoad={() => setStatus("ready")} onError={() => setStatus("failed")} />}
    </div>
  );
}

export function Credit({ name }: { name?: PhotoName }) {
  return <a className="photo-credit" href={`/credits${name ? "#" + name : ""}`} target="_blank" rel="noopener noreferrer">
    {name ? "© " + clubPhotos[name].credit : "攝影與字體授權"}
  </a>;
}
