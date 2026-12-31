import { ChartNoAxesColumn } from "lucide-react";
import type { Checkin, ReactionKind } from "../types";
import { formatSelectedDate } from "../lib/date";
import { ActivityRail } from "./ActivityRail";
import { ClubMark } from "./Brand";
import { ClubPhoto, Credit } from "./ClubPhoto";
import { MonthHeading, useMonthTurn, type MonthPaging } from "./MonthHeading";

type FriendFeedProps = MonthPaging & {
  checkins: Checkin[];
  localOnly?: boolean;
  onProgress: () => void;
  onReact?: (checkinId: string, reaction: ReactionKind | null) => Promise<void>;
};

export function FriendFeed({ checkins, localOnly, onReact, onProgress, ...paging }: FriendFeedProps) {
  const groups = new Map<string, Checkin[]>();
  for (const checkin of checkins) {
    const group = groups.get(checkin.date) ?? [];
    group.push(checkin);
    groups.set(checkin.date, group);
  }
  const dates = [...groups.keys()].sort((a, b) => b.localeCompare(a));
  const page = useMonthTurn(paging.month);
  const photo = localOnly ? "bend" : "lift";
  return (
    <section className="friend-feed">
      <header>
        <h1><span>{localOnly ? "我的" : "好友"}</span>{localOnly ? "紀錄" : "動態"}</h1>
        <p>{localOnly ? "紀錄保存在這個瀏覽器，換裝置前記得備份。" : "這裡只會出現「今天有練」社團成員的紀錄。"}</p>
        <button className="activity-progress-link" onClick={onProgress}><ChartNoAxesColumn size={19} />我的訓練進度</button>
        <figure>
          <ClubPhoto name={photo} sizes="(max-width: 760px) 38vw, 390px" />
          <figcaption><Credit name={photo} /></figcaption>
        </figure>
      </header>
      <div className="feed-pages">
        <MonthHeading {...paging} feed />
        <div ref={page}>
          {dates.length ? dates.map((date) => (
            <div className="friend-feed__day" key={date}>
              <time className="friend-feed__date" dateTime={date}>{formatSelectedDate(date)}</time>
              <ActivityRail date={date} checkins={groups.get(date) ?? []} localOnly={localOnly} onReact={onReact} />
            </div>
          )) : (
            <div className="friend-feed__empty"><ClubMark />
              <p>{localOnly ? "這個月還沒有訓練紀錄。" : "這個月還沒有好友動態。"}</p>
              <small>試著往前翻一個月，或點封面的手寫標題記下一次訓練。</small>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
