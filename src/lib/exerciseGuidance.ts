import type { GuideExercise } from "../types";
import { contentReviews } from "../data/contentReviews.generated";

export const exerciseAliases: Record<string, string> = { "dumbbell-triceps-extension": "dumbbell-overhead-triceps-extension" };
export function canonicalExerciseId(id: string) { return exerciseAliases[id] ?? id; }

export function equipmentGuidance(exercise: GuideExercise): { setup: string; weight: string; easier: string } {
  const { equipment, id } = exercise;
  const setup = equipment === "徒手" || equipment === "瑜珈墊"
    ? "在防滑平面保留活動空間；需要椅子或扶物時，選無輪、穩固且不滑動的支撐。地板動作可用墊子減少壓迫。"
    : equipment === "啞鈴" || equipment === "壺鈴" ? "確認握把乾燥、重量固定；先用輕重量確認活動路徑，使用長椅時確認靠背與座椅已鎖定。"
    : equipment === "槓鈴" || equipment === "曲槓" || equipment === "史密斯機" ? "先確認安全擋桿、掛鉤與重量固定。空槓也有重量；不熟悉卸槓與回架時先請現場人員協助。"
    : equipment === "地雷管" ? "使用固定牢靠的專用地雷管底座及相容握把，槓片以安全扣固定；不把槓尾隨意頂在牆角。"
    : equipment === "單槓" ? "確認單槓安裝牢靠、握把乾燥，地面與頭頂留足空間；不跳躍搶握不熟悉的高槓。"
    : equipment === "彈力帶" ? "檢查彈力帶有無裂痕，固定點不可鬆脫；避免讓帶子回彈朝向臉部。"
    : "依機身圖示調整座椅、靠墊與起始位置；不同器械的轉軸與支撐位置不同，不一律以膝蓋對軸。插銷完全插入，先以最低可控阻力試做；不確定設定時請現場人員協助。";
  const single = ["dumbbell-squat", "dumbbell-row", "dumbbell-triceps-extension", "dumbbell-overhead-triceps-extension", "dumbbell-pullover", "seated-dumbbell-overhead-extension", "single-arm-dumbbell-kickback", "dumbbell-concentration-curl", "seated-dumbbell-wrist-curl", "seated-reverse-wrist-curl", "dumbbell-sumo-squat"].includes(id);
  const weight = equipment === "啞鈴" ? single ? "記錄單顆啞鈴重量（雙手共持一顆也只記這一顆）。單側動作可選每側各做，兩側重量不同時可選左右分開。" : "預設記錄每手單顆啞鈴重量，同時舉起兩顆會按兩顆計算訓練量。若填兩手合計，請選總重。"
    : equipment === "輔助引體機" ? "用正數填機台輔助量，畫面用負號表示減重。相同機台上，輔助越多通常越省力。"
    : equipment === "槓鈴" || equipment === "曲槓" ? "記錄槓本身加左右槓片的總重量；不同槓重不同，先確認標示。"
    : equipment === "地雷管" ? "記錄活動端加上的槓片總重量，不含槓本身；在心得註明槓長與機型，勿與槓鈴總重直接比較。"
    : equipment === "史密斯機" ? "機型有不同配重與槓重，依機台標示記錄並在心得註明機型；不要直接與自由槓比較。"
    : equipment === "徒手" || equipment === "瑜珈墊" || equipment === "單槓" ? "一般留空代表自重；額外負重才填 kg。伸展不以增加重量為目標。"
    : equipment === "彈力帶" ? "依器材標示填阻力等級，可在器材設定記錄品牌與顏色。不同品牌的等級分開比較。"
    : equipment === "壺鈴" ? "記錄使用的單顆壺鈴重量。" : "記錄同一機台的標示重量；滑輪倍率與機型不同，不能直接跨機台比較。";
  const alternatives: Record<string, string> = {
    "push-up": "可先改為牆面伏地挺身；若手腕或肩膀疼痛，停止而非硬做。",
    "incline-push-up": "可改為牆面伏地挺身，降低支撐負荷。",
    "bodyweight-squat": "可改為椅子坐站，或縮小下蹲幅度。",
    "dumbbell-squat": "先放下重量，改徒手深蹲或椅子坐站。",
    "front-plank": "先縮短維持時間；可改仰躺腳跟滑行練習軀幹控制。",
    "dead-bug": "可先改為仰躺腳跟滑行，縮短伸腿距離。",
    "bird-dog": "先只移動一隻手或一隻腳，軀幹能穩定再進行對側伸展。",
    "knee-side-plank": "可縮短維持時間；肩部不舒服時不要繼續承重。",
    "pull-up": "可改用輔助引體機，依機型調整輔助量；不要靠大幅擺盪完成。",
    "diamond-push-up": "先改一般伏地挺身或牆面伏地挺身，手腕不舒服時停止。",
    "dumbbell-bulgarian-split-squat": "先改後腳不墊高的徒手原地分腿蹲，必要時扶穩固定架。",
    "dumbbell-standing-calf-raise": "可改扶椅雙腳提踵，先在平地徒手練穩。",
    "russian-twist": "若坐姿不穩或腰背不舒服，先改死蟲或仰躺腳跟滑行。",
    "supine-leg-raise": "縮小下降幅度或彎膝；仍無法穩定腰背時改仰躺腳跟滑行。",
  };
  return { setup, weight, easier: alternatives[id] ?? "先減少次數、時間、負重或活動幅度。只在舒適範圍內練習；出現疼痛、麻木、頭暈或不適時停止，不把不舒服當成正常訓練目標。" };
}

// Legacy shared videos have no exercise-specific chapter evidence. Never present them as a verified demonstration.
export function videoNeedsReview(exercise: GuideExercise): boolean {
  const audit = contentReviews[exercise.id]?.video;
  const review = audit?.check;
  if (!review || audit.status !== 'spot-checked' || audit.reviewedEmbedUrl !== exercise.video.embedUrl) return true;
  try {
    const url = new URL(exercise.video.embedUrl);
    return url.pathname !== `/embed/${review.videoId}` || !["www.youtube-nocookie.com", "www.youtube.com"].includes(url.hostname)
      || Number(url.searchParams.get("start") ?? 0) !== (review.start ?? 0)
      || Number(url.searchParams.get("end") ?? 0) !== (review.end ?? 0);
  } catch { return true; }
}

export function videoFrameClass(exercise: GuideExercise) {
  try {
    const url = new URL(exercise.video.watchUrl);
    if (["www.youtube.com", "youtube.com"].includes(url.hostname) && url.pathname.startsWith('/shorts/')) return 'exercise-video__frame exercise-video__frame--portrait';
  } catch { /* Invalid URLs retain the ordinary layout; playback validation is separate. */ }
  return 'exercise-video__frame';
}
