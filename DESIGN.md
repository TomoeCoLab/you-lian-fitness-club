# 有練 YOU LIAN · 日常的運動手冊

有練是朋友之間共用的私人訓練日誌。有人第一次查深蹲，也有人正在跑步機上等下一段。兩個人打開同一本手冊，第一個人要看清楚動作，第二個人要在半秒內讀到數字。

把這本手冊分成三種閱讀速度。**日曆像翻月刊，指引像查圖鑑，訓練像讀碼錶。** 內容從容，操作直接。桌面上看得到跨頁關係，在手機上每一步都要能退回來。

## 01　名字與標記

- 中文「有練」排在「YOU LIAN」上面。首頁的問句是「今天想怎麼練？」。完成一筆紀錄，這一天就有了答案。
- `Brand.tsx` 的 `ClubMark` 用兩條向右上方傾斜 24° 的開放跑道和一個磚紅點構成。保留開口，讓圓點與外圈分開。字標用可選取的真實文字。緊湊狀態只留圖記。
- 圓點跟著使用情境變化。首頁是「今天，有練。」的句點，日曆是圈註，訓練中只留下表示剩餘時間的線。圖案只放在能說明狀態的地方。
- `public/app-icon.svg` 是安裝圖示的版本，另備 192 和 512 像素 PNG。更新時一併檢查 `manifest.webmanifest`、主題色、首頁引用與離線清單。
- 介面用台灣繁體中文。動詞在前，標籤描述點擊的結果，例如「加入今日課表」「自動換圖」「停止休息」。可見文字和無障礙名稱必須容易對照。每個沒有文字的按鈕都要有明確名稱。

## 02　排字與數值

字體全部由本站提供。`src/styles/foundation.css` 定義字型與比例，`index.html` 只預載常用的兩個中文字檔。保留 `font-display: swap`、`font-synthesis: none`、`lang="zh-Hant-TW"` 與中文避頭尾規則。

| 角色 | 字體與字重 | 用法 |
| --- | --- | --- |
| 中文標題 | Noto Serif TC，500、600 | 字標、日期標題、動作名、章節。主標字距 .04em，行距 1.28 |
| 中文內文 | Noto Sans TC，400、500 | 操作和長篇教學。內文行高 1.65，段落與步驟 1.8 |
| 月份和序號 | Newsreader | 大月份、英文月份、編排索引。上下行以字面基線對齊 |
| 介面英文、數字 | IBM Plex Sans | 配重、次數、秒數和訓練總量。時間、表格和數值輸入採等寬數字 `tabular-nums` |

`--book` 與 `--ui` 各自把拉丁字母放在繁體字型之前。姓名、自訂動作與少見字由系統字體接續。漢字用缺字回退，避免整個段落因一個少見的字換字形。不要對英數強制全形。操作中保留「22.5 kg × 8 次」「4.0 km/h」「02:00」的單位和小數點。英數與單位盡量成組換行，長動作名優先換行。

| 變數 | 手機 | 桌面 |
| --- | --- | --- |
| `--title` | 26–34 px | 36–52 px |
| `--section` | 22 px | 24–32 px |
| `--article` | 19 px | 20–26 px |
| `--body` | 15.5 px | 16 px |
| `--small`、`--caption` | 14、13 px | 14、13 px |

上表以瀏覽器預設 16 px 的根字級換算。大標和欄距隨可用寬度變化。表單欄位保留 1rem，降低手機聚焦時頁面跳動的機會。數字讀值需以實際載入的字體量測，尤其是 00:00、01:11、08:58 和 22:34。

## 03　紙、樹蔭、跑道

| 變數 | sRGB | 用途 |
| --- | --- | --- |
| `--paper`、`--ivory`、`--white` | `#faf9f3`、`#f0efe6`、`#fffefa` | 紙面、次要區域、欄位與彈層 |
| `--ink`、`--muted` | `#202822`、`#5e675e` | 正文、圖說與次要資訊 |
| `--forest`、`--leaf`、`--soft` | `#1e4035`、`#305d4b`、`#e5ebe1` | 主動作、文字連結、當前列 |
| `--clay`、`--rust`、`--wash` | `#bd5639`、`#9b402c`、`#f6e8dc` | 記號和進度、強調小字、溫色底 |
| `--rule`、`--edge`、`--field-line` | `#d6d8cd`、`#a8afa3`、`#808a7e` | 1 px 內頁線、外緣、可輸入邊界 |
| `--alert` | `#982e23` | 錯誤文字，旁邊給具體處理方式 |

磚紅的 `--clay` 適合畫線或圓點。小字改用 `--rust`。只有當前列和必要提醒鋪底色。一般文字至少 4.5:1，大字和控制邊界至少 3:1。選取、錯誤與完成狀態同時給文字、勾選、形狀或程式語意。

## 04　欄線與留白

- 內距以 `--space-1` 到 `--space-6` 的 4、8、12、16、20、24 px 為基準。4–8 px 連結同一組內容，12–16 px 隔開相鄰動作，20–24 px 換段。字面、圖說、觸控範圍可以局部微調。頁邊、跨頁溝與安全區各有獨立尺寸。
- `--frame` 上限 1352 px。日曆桌面採 1.48 比 1 的兩頁式版面，左頁看月份與選定日期，右頁看照片與今日狀態。`--spread` 在 30–76 px 之間。手機把進行中的訓練提到照片前面，空白日誌先顯示選課入口。
- 760 px 以下用底部三項導覽。保留 62 px 加安全區，高度緊張時收斂頁首。761 px 以上回到欄首導覽。圖鑑在 761–1199 px 是兩欄，1200 px 起拆出分類索引。列表、詳情分開滾動，以 `minmax(0, 1fr)` 和 `min-height: 0` 讓內容在自己的範圍內捲動。
- 裝飾圖片直角。輸入框與按鈕的 `--radius` 是 5 px，桌面對話框 `--dialog-radius` 是 8 px，手機底表 `--sheet-radius` 是頂角 14 px。圓形留給頭像、日期和小型狀態。浮層才使用陰影和遮罩。
- `--hit` 最小 44 px。小圖示可以用留白擴展按壓範圍。全螢幕採 `100dvh`，四邊保留 `env(safe-area-inset-*)`。橫向手機需要同時測試高度與寬度。表單的最後一欄必須能捲到鍵盤與操作列上方。

## 05　元件怎麼組合

| 情境 | 元件與樣式 | 互動規則 |
| --- | --- | --- |
| 進入社團 | `Brand`、`LoginScreen`、`Navigation`、`ProfileMenu`，見 `shell.css` | 登入與訪客入口同頁，使用前交代儲存位置。會員看好友動態，訪客看我的紀錄。鍵盤可用上下鍵、Home、End 及 Escape 選擇和返回 |
| 本月日誌 | `MonthHeading`、`Calendar`、`TodayTraining`、`HeroCarousel`，見 `journal.css` | 月份是定位，今天用實心標示，有紀錄畫圈，選取日期鋪底。日期下方是當天紀錄。同日多場保留場次，計算天數以不同日期為準。完成後可由「查看今天的訓練」回看，待練課表仍優先 |
| 動作圖鑑 | `TrainingGuide`、`EquipmentIndex`、`MovementRow`、`GuideNotes`，見 `guide.css` | 搜尋、類別、收藏、最近查看、自訂清單在索引。內建與自訂動作用相同加入方式，可連續選取。沒有結果時可清除條件。切到詳情再返回保留查詢和原捲動位置 |
| 圖解與影片 | `ExerciseGuideSheet`、`ExerciseDiagram`、`DiagramViewer` | 圖解保留完整比例，步驟緊接其後。保留開大圖、縮放、平移、文字、出處、審核狀態及橫直影片的原始比例。圖解失敗要有文字替代，影片不可用要交代原因 |
| 選課和備課 | `TrainingLibraryDialog`、`WorkoutPlanSheet`、`AiWorkoutSheet`，見 `programs.css` | 先看份量與階段，再加入。移動按鈕可長按 300 ms 拖曳，支援 Alt 加上下鍵。相同動作的暖身、主訓、收操分列。未完成和已完成的組次分開處理 |
| 實際訓練 | `WorkoutSetEditor`、`CardioTraining`、`RestTimer`、`TimeTrack`，見 `training.css` 和 `equipment.css` | 頁首留返回動作庫與完整課表。主區先讀動作、組次、負重與目標，器材記法和配槓按需展開。返回圖鑑時倒數縮成一行，可展開控制。今日課表和縮小倒數各保留至少 48 px 高的點按區。既有計時資料是唯一時間來源 |
| 打卡和回顧 | `CheckinDrawer`、`FriendFeed`、`ActivityRail`、`ActivityDetailDialog`，見 `record.css` | 快速、標準、詳細三種入口共用送出流程。保留私人備註、圖片、回應、備份、通知選擇與重試。朋友的紀錄按時間閱讀，進度只和自己過去比較 |
| 浮層與系統狀態 | `TrainingSheet`、`PwaStatus`，見 `sheets.css` 和 `shell.css` | 標題、可滾動內容、動作列各自定位。對話框開啟時背景不可互動或捲動。結束時回到原按鈕。只在底表標題區接受向下手勢，拖超過 84 px 才關閉。保留關閉按鈕、Escape 與返回操作 |

操作使用 `primary-button`、`outline-button` 和 `icon-button` 等既有樣式。一個操作區只有一個明確優先動作。獨立表單使用可見標籤，單位跟著欄位，提示文字不能取代標籤。送出中防重複點擊。載入用簡短狀態，沒有資料時提供下一步，錯誤留在能處理它的位置。成功訊息可消失，未送出的內容要留著。

## 06　動態的用途

時間依 `foundation.css`、`motion.css` 及特定元件設定。主緩動 `cubic-bezier(.23,.72,.24,1)`。同一個狀態變化只挑一個重點。

| 時機 | 表現 | 時間 |
| --- | --- | --- |
| 手指或滑鼠操作 | 按鈕顏色與導覽指示線移動。精確滑鼠才有箭頭位移和相片微放大 | 基準 `--tap` 145 ms |
| 加入課表、收藏、做完一組 | 加入按鈕、勾選或數量短暫變化，保持列表位置 | 190–210 ms |
| 切換動作或打開詳情 | 文字和圖解淡入，列表留在原處。底表短距離上移，桌面打卡從側邊進入 | 225–270 ms |
| 進入訓練、切換主頁 | 操作列就位、內容淡入，標題最多移動 7 px | `--turn` 290 ms，頁面 330–335 ms |
| 日誌翻月、打卡 | Web Animations API 依月份差移動 10 px，可取消。圈記用 SVG 的 `stroke-dashoffset` 描出 | 275、440 ms |
| 倒數、休息 | 以剩餘秒數和總長度直接算 SVG 路徑比例。切到背景再回來按實際時間校正 | 線性更新 400 ms |
| 攝影 | 圖片解碼後以小幅遮罩與透明度展開。預設靜止，按「自動換圖」後每 9 秒換一張。手動選圖會停止自動換圖 | `--reveal` 580 ms |

動態由 CSS、瀏覽器 Web Animations API、SVG 與 Pointer Events 處理。沒有新增動畫套件。`prefers-reduced-motion: reduce` 下關閉進場、平滑捲動和翻頁位移，保留選取、剩餘時間與完成結果。快速切換時取消舊動畫，不能等動畫結束才更新資料。

## 07　照片、字體與圖示來源

照片呈現日常的路、樹影和一起運動的人。只選有明確再利用權利的攝影，保留作者、原作名、來源、授權和修改說明。`public/credits.html` 是站內可開啟的清單，從圖說、登入頁或帳號選單抵達。

| 檔名與位置 | 原始作品及作者 | 授權 |
| --- | --- | --- |
| `hiyoshi`，登入主圖 | [ふり向くな君は美しい](https://commons.wikimedia.org/wiki/File:%E3%81%B5%E3%82%8A%E5%90%91%E3%81%8F%E3%81%AA%E5%90%9B%E3%81%AF%E7%BE%8E%E3%81%97%E3%81%84_(8148196166).jpg)，chia ying Yang | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `yuandong`，日誌首頁 | [2017 員崠國小操場](https://commons.wikimedia.org/wiki/File:2017%E5%93%A1%E5%B4%A0%E5%9C%8B%E5%B0%8F%E6%93%8D%E5%A0%B4.jpg)，Taiwankengo | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `mukogawa`，日誌輪播 | [2016 0426 Mukogawa River Amagasaki](https://commons.wikimedia.org/wiki/File:2016_0426_Mukogawa_River_Amagasaki.jpg)，Hirojin taja | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `tokyo`，圖鑑欄首及日誌輪播 | [国立霞ヶ丘陸上競技場](https://commons.wikimedia.org/wiki/File:%E5%9B%BD%E7%AB%8B%E9%9C%9E%E3%83%B6%E4%B8%98%E9%99%B8%E4%B8%8A%E7%AB%B6%E6%8A%80%E5%A0%B4_(National_Olympic_Stadium)_(14151146399).jpg)，Kentaro Ohno | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |

- 攝影檔來自 Wikimedia Commons，依 EXIF 轉正、等比縮成 640 與 1600 px 寬並轉為 WebP。`ClubPhoto` 使用 `srcSet`、`sizes`、固有尺寸和替代文字，依版面取景。BY-SA 照片衍生檔維持相同授權。攝影作者與有練會員身分無關。
- 原 v1.16.0 的動作資料、教學圖解、影片連結、內文與署名另行管理。保留既有「AI 輔助圖解」標記和審核限制。圖解不可套用攝影的裁切、遮罩或濾鏡。新增品牌素材不使用生成圖片或生成式網站概念圖。
- [IBM Plex Sans](https://fontsource.org/fonts/ibm-plex-sans) 和 [Newsreader](https://fontsource.org/fonts/newsreader) 由 Fontsource Variable 的 `latin-wght-normal.woff2` 提供。繁中使用 [Noto Sans TC](https://github.com/google/fonts/tree/main/ofl/notosanstc) 和 [Noto Serif TC](https://github.com/google/fonts/tree/main/ofl/notoseriftc)。四套均採 SIL Open Font License 1.1，授權隨檔保留於 `public/fonts/*-OFL.txt`。
- 功能圖示來自 [Lucide](https://lucide.dev/license)，見 `public/fonts/lucide-LICENSE.txt`。線寬 1.7，常用尺寸 16–22 px。圖示配合文字時避免重複朗讀。跑道、圈記、計時線由專案以 SVG 繪製。

### 字型維護

一般建置直接讀取已提交的 WOFF2。若介面文案、器材名或教材有大幅變更，可依下列步驟更新字集。

1. 將 Google Fonts 的 `NotoSansTC[wght].ttf` 及 `NotoSerifTC[wght].ttf` 放在專案外的資料夾，分別命名為 `NotoSansTC.ttf`、`NotoSerifTC.ttf`，同時核對原始授權。
2. 在獨立 Python 環境安裝 `fonttools` 和 `brotli`，確認 `pyftsubset` 在 PATH 內。執行 `python3 scripts/subset-club-fonts.py /path/to/fonts`。
3. 核對四個輸出檔、文案與冷啟動下載量。登入與日曆常用字放在 ui，圖鑑與深層表單補在 book。不要把會員姓名或私人紀錄送進字集工具。

本版原始 TTF 的 SHA-256 供日後比對。

- Sans TC　`864727d210d54f2537bbe23b3a839436c3992af72de9322af5270897246bd44f`
- Serif TC　`0077e18f57c6908f4a000969880940bdb0dad057c0e8d98b49dc364c3d1b09c6`
## 08　取材與取捨

本次以瀏覽器觀察下列網站的公開畫面。研究的目的在於決定內容先後、行距和操作方式。攝影、字標和版面都另有自己的設計。

- [POPEYE](https://popeyemagazine.jp/) 的刊頭和日期、[BRUTUS](https://brutus.jp/) 的圖文索引讓讀者能從封面走進文章。有練用月份和一張照片定位，往下才是一天的故事。
- [Casa BRUTUS](https://casabrutus.com/) 與 [Kinfolk](https://www.kinfolk.com/) 給攝影與圖說各自的位置。照片旁保留地點和作者，文字避開畫面主體。
- [HOUYHNHNM](https://www.houyhnhnm.jp/) 的密集編排與 [MUJI](https://www.muji.com/) 的分類層級，對應到圖鑑中的索引、細線與窄欄。搜尋、收藏和加入不需要三次換頁。
- [Tracksmith](https://www.tracksmith.com/) 的運動情境啟發生活化選材。空操場、河堤和同伴能說明日常運動的環境，減少攝影棚擺拍感。
- [Awwwards](https://www.awwwards.com/)、[Godly](https://godly.website/)、[Siteinspire](https://www.siteinspire.com/)、[Hoverstat.es](https://www.hoverstat.es/)、[Curated](https://www.curated.design/) 與 [Mobbin](https://mobbin.com/) 只參考可見的導覽、索引、間距及動態尺度。訓練優先保留原生捲動、鍵盤、低耗電和隨時中斷的能力。

### 避免制式生成感

1. 保留與情境有關的資料。頁旁英文必須有月份、單位、姓名或品牌等實際用途。不要假刊號、假數字、虛構紀錄、熱量推估、倒數連勝和滿版激勵口號。
2. 用字級、對齊、空白和一條線表達層級。避免重複卡片、膠囊牆、漸層光暈、毛玻璃、圖示底座和多餘統計環。
3. 讓真實照片和素材本身說話。運動圖解要能讀完最邊緣的字。不要為一組看齊的縮圖裁去器械、腳或教學步驟。
4. 每次增加動畫，先說明它幫使用者確認了什麼。找不到用途就移除。避免自動輪播、強制滾動、連續視差或動畫鎖住下一次操作。
5. 檢查空課表、只有一筆資料、同一天很多場、自訂長名稱、無網路和瀏覽器返回。每個狀態都該看起來像同一本手冊。

## 09　工程和資料界線

- `src/main.tsx` 依序匯入共用基礎、外框、日誌、指引、訓練、底表、紀錄、課表、器材與動態。規則放回負責該元件的樣式檔。小螢幕調整跟著元件放，不在另一支全域檔追加一批覆寫。降低動態的規則需要能蓋過特定選擇器。
- v1.16.0 是相容基準。保留 `#/guide`、訪客與會員儲存範圍、IndexedDB 照片、舊草稿、跨日選項、課表中相同動作的獨立識別、紀錄與備份格式。區分總訓練時間、動作的計時總和、配重及輔助重量。不要從畫面上的文字反推資料。
- 會員是指定 Discord 伺服器的成員。前端不能替代伺服器的權限驗證。維持 webhook 的「有練 · YOU LIAN」身分與既有分段內容，禁止群體提及。勿把會員資料或工作草稿當成展示素材。
- 日期與時分依台北時間顯示。`formatCheckinTime` 讀取 D1 的 UTC 時間字串和訪客 ISO 時間，保留原始值。Service Worker 分別快取首頁及授權頁，排除 API 和私人內容。新增首頁必要資源時，須檢查首次載入後就離線的情況，並關閉 Service Worker 測試完全沒有快取時的替代內容。
- 只在隔離環境用訪客與本機示範會員驗證。依序跑 `npm test`、`npm run check`、`npm run test:browser`、`npm run build`。既有專案沒有獨立 lint 指令。瀏覽器另檢查寬 320、375、390、430、768、1024、1280、1440、1920 px、橫向手機及 760/761、1199/1200 兩側。
- 每次較大變更至少三輪實際瀏覽器檢視。先從首頁到最後一筆紀錄看整體，再看中文字型、長名稱、教學圖比例與數字寬度，最後做觸控、鍵盤、錯誤恢復與中斷測試。記下修正前後畫面，標明未實測的真機與外部服務。
