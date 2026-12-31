import { useState } from "react";

export const clubPhotos = {
  hiyoshi: { title: "日吉丘", alt: "四個人並肩跑過樹蔭下的緩坡", height: 901, credit: "chia ying Yang" },
  yuandong: { title: "竹東・員崠國小", alt: "員崠國小樹下的紅色跑道和遠處草地", height: 1067, credit: "Taiwankengo" },
  tokyo: { title: "東京・國立霞丘陸上競技場", alt: "紅土色田徑跑道上的白線與第五道標記", height: 1067, credit: "Kentaro Ohno" },
  mukogawa: { title: "尼崎・武庫川", alt: "跑者沿著武庫川河堤小徑慢跑，遠處有一座橋", height: 1200, credit: "Hirojin taja" },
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
