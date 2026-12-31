# 有練 YOU LIAN　把每次練習留在日曆上

**一本可以直接開始訓練的運動雜誌。** 封面的手寫字提出今天唯一的問題「今天想怎麼練？」。點字就能選動作。往上推，日期和紀錄像一頁紙覆上封面。進入訓練，版面只留下動作、組次、重量與時間。

## 01　有練的字標

把「有」的第一橫畫成一支兩端上片的槓鈴。撇筆穿過橫槓，下方的「月」留下兩道明亮的空隙。「練」沿用繁體的糸與柬，把密集的筆畫拆開，縮成小圖示時也有呼吸空間。字面向右傾 6°。英文 YOU 與 LIAN 各佔一行，借用槓片的圓孔、直邊和切角。即使封面在跑步，標記依然指向力量訓練。

| 用途 | 檔案 |
| --- | --- |
| 頁首、載入畫面、授權頁 | `public/brand/wordmark.svg`，深底用 `wordmark-white.svg` |
| 封面直式組合、純中文 | `public/brand/cover.svg`、`han.svg` |
| 打卡章、訓練頁、空狀態 | `public/brand/mark.svg`、`mark-white.svg` |
| 瀏覽器、主畫面 | `public/app-icon.svg`、`app-icon-192.png`、`app-icon-512.png` |

從 `scripts/build-brand.mjs` 修改輪廓，執行 `npm run assets:brand`。字標與英文都是向量路徑，不依賴使用者的字型。保留原比例與周圍至少一個橫筆寬的空白。小於 94 px 的寬度優先用單字章。PWA 的可遮罩圖示把圖形收進中央安全區。不要把標誌拿來當播放或返回鍵。

## 02　誰在說話

| 場合 | 字面與排法 |
| --- | --- |
| 邀請、題字 | `--brush` 用片岡佑之的 **Yuji Boku（佑字 朴）**。「今天，有練。」直排。封面按鈕在手機分兩行、錯開基線，在桌面把兩句分到跑者兩邊。保留「麼、練」等繁中字形，缺字回到繁中明體。 |
| 標題、月份、索引 | `--book` 用 **Newsreader** 配 **Noto Serif TC**。用大月份定位，以次一級的英文月名、年份補足資訊。中文標題字距約 0.02–0.04 em。 |
| 操作、說明 | `--ui` 用 **IBM Plex Sans** 配 **Noto Sans TC**。內文 16 px、行高 1.65。次要文字 14 px，圖說 13 px。欄位文字至少 16 px，避免觸控輸入時自動放大。 |
| 訓練數字 | 時間、組次、重量與次數採等寬數字。把 kg、km/h、%、秒貼近它們的數值。計時器換到小時格式需縮字，不能把末位推離畫面。 |

頁面大標 `--title` 為 36–52 px，章節 `--section` 為 24–32 px，文章 `--article` 為 20–26 px。固定短句可以破格。動作名稱、課表、備註與會員姓名要容許換行。中文全形標點與數字分工清楚。英文只用於品牌、月份、器材、技術詞與單位。

## 03　紙、墨與筆記

| 用途 | 色票 | 在紙色上的對比 |
| --- | --- | --- |
| 紙面 `--paper`、圖像底 `--stone` | `#fcfbf8`、`#f2f1ed` |  |
| 主動作、字標 `--strong-ink` | `#171b21` | 16.70∶1 |
| 內文 `--ink` | `#24272a` | 14.51∶1 |
| 圖說 `--muted` | `#5e636a` | 5.85∶1 |
| 訓練數值 `--navy`、選取底 `--soft` | `#243e72`、`#eaf0f6` | 藍字 10.11∶1 |
| 圈記與時間軸 `--clay` | `#c24c2d` | 4.65∶1 |
| 當下那一組、短標、焦點 `--rust` | `#a43920` | 6.37∶1 |
| 分隔線 `--rule`、較深線 `--edge`、輸入線 `--field-line` | `#dddedc`、`#acb2b7`、`#828688` |  |
| 警示字 `--alert`、淺底 `--wash` | `#96281d`、`#f9eae1` |  |

這些比值是純色的 WCAG 相對亮度計算。影片上的字還要分別檢查亮部、暗部及每個斷點的取景。狀態一律加上文字、圈記、線或勾，不能只改顏色。

## 04　從封面到紀錄

1. **登入**。場館、直排標題、字標各佔一欄。手機先顯示標誌，照片旁留一道直排文字，登入和訪客的資料說明與按鈕相鄰。
2. **日曆**。封面沒有選圖器。「今天想怎麼練？」本身是原生按鈕。點開可自己選動作、從課表開始、練完直接打卡，也可安排一週。已有課表時大字變成開始、繼續、跨日處理或儲存。點左下課表名稱仍能進入其他選項。頁尾有「記下今天」，帳戶選單保留「今天有練」。月曆的「今天」定位日期，點日期帶到當天的紀錄。
3. **動作圖鑑**。先搜尋，再依需要展開部位與器材。套用前先看到結果數，關閉就捨棄這次篩選。自訂、收藏、最近查看都在同一排。內建與自訂動作沿用相同的加入操作，允許連續選取。手機點名稱看教材，桌面用雙欄，切換指引要保留清單位置。
4. **今日課表**。預設列出序號、名稱與訓練量。有氧保留階段、時間、速度和坡度。點名稱前往該動作，展開單項才顯示編輯工具。拖曳把手、鍵盤排序、刪除與復原都要可用。相同動作的各段各有自己的識別。
5. **訓練**。完成一組、下一組、倒數留在拇指可及的位置。「訓練設定」收納器材、記法、配槓、休息和備註。「編輯組數」才顯示刪除。「計時選項」收納不必每段重選的設定。畫面不隱藏正在使用的單位或輔助重量意義。
6. **課表與進度**。課表庫、一週安排、訓練進度共用一個有鍵盤導覽的視窗。先讀摘要，打開預覽才出現複製、編輯和刪除等選項。保留已有進度的保護提示。
7. **我的紀錄與好友動態**。訪客和會員看到的範圍不同。個人頁用伸展照，會員頁用舉重照，先依年月、再依日期閱讀。空月份用一枚「有」字章，不補虛構數字。

## 05　頁面、欄距和控制項

- 全站共用 `src/styles/foundation.css`。文字欄最寬 1352 px。`--gutter` 依視窗縮放，`--spread` 為 38–82 px。封面影像可超出欄線。內容間距用 4、8、12、16、20、24 px，章節間用更寬的空白。
- 寬度 760 px 以下採底部導覽，761 px 起為上方導覽。桌面日曆左右分欄，手機上下堆疊。紙邊與內容需同時考慮瀏海、底部手勢區和橫放。封面高度用 `svh` 保持穩定，表單則要能隨可見視窗縮短。
- 圖鑑、課表和紀錄以線與間距分組。預設直角，操作元件半徑 3 px、對話框 8 px、底表上緣 14 px。一行只留一個視覺主動作。主要控制項可點範圍最少 44 × 44 CSS px，鍵盤有可見焦點。
- 用真正的 `button`、`input`、`select`、`details`、`dialog` 和標題層級。欄位保留可讀的名稱與計量單位。每個圖示按鈕都要有對應的動作名稱。彈層支援 Esc、關閉後歸還焦點，拖曳排序還有 Alt 加方向鍵的替代操作。
- 載入保留區域，找不到動作可清空條件，授權失敗或斷線要明示重試方式。不要用照片填補遺失的動作圖解。打卡回條不搶走焦點。

## 06　動效分配

| 觸發 | 畫面與做法 |
| --- | --- |
| 登入與圖文扉頁 | 照片沿斜切邊顯影，題字稍後出現。圖片外框保留寬高，文字和按鈕先能操作。 |
| 開啟日曆 | 五道遮片每道錯開 65 ms，在 1.1 秒內揭開黑白短片。同時按筆路顯露「今天想怎麼練？」。每字的 SVG 遮罩沿用真正的繁中文字形，最後留下雙筆紅箭頭。遮罩約 1.8 秒後拆除，按鈕從第一幀就能點。 |
| 往下讀 | `position: sticky` 固定影片。每幀讀取日曆紙緣的實際位置，更新 `--turn-page` 等局部變數。題字退墨、海面轉成印刷網點，紙邊弧度隨進度先起後落，月份放大再歸位，日期從左至右顯現。手指往回滑時動效跟著倒轉。保留原生捲動與各頁位置。 |
| 換月、翻頁、打卡 | Web Animations API 依上、下月方向平移日期，月份數字重新排印。打卡日以 SVG 落筆圈選。導覽底線隨頁籤移動。 |
| 看指引、加入課表 | 指引圖和內文輕淡入，保留原有清單位置。加入後有勾、數量回饋，保持清單開啟。手機底表支援下拉收起。 |
| 訓練與組間休息 | 組次完成時畫出勾號。計時細線跟著剩餘秒數更新，視覺過渡與實際時間分開。計時、跨頁恢復與儲存不依賴動畫結束事件。 |

一般回饋 `--tap` 為 145 ms、換頁 `--turn` 為 290 ms、顯影 `--reveal` 為 580 ms，主要曲線 `cubic-bezier(.23,.72,.24,1)`。影片由原生 `video` 播放，筆畫和紙緣是 SVG，其餘由 CSS 及少量 `requestAnimationFrame` 完成。這些特效不需要 WebGL 或 Three.js。

### 動態與可用性

- 影片無音軌、循環、頁內播放。右下可暫停，紙頁完全蓋過或分頁切到背景就停止。使用者手動暫停後，往返捲動不應自動播放。被蓋過的操作不能留在鍵盤焦點順序。
- `prefers-reduced-motion: reduce` 直接顯示成字、封面靜幀與日曆，取消轉場和自動播放，可手動播放。瀏覽器回報 `saveData` 時也先用靜幀。影片錯誤回到 WebP。手寫題字仍是同一個按鈕。
- `public/sw.js` 預存品牌圖形、字型、款式較小的照片和短片靜幀。影片交給瀏覽器處理分段讀取。API 與會員內容不放進介面快取。

## 07　素材來源與維護

新攝影與封面影片依 [Pexels License](https://www.pexels.com/license/) 使用。它有自己的條款，不以 CC 名義散布。人物沒有為本服務代言。作品名稱、原始頁面和作者也可在站內 `/credits` 查看。

| 畫面 | 作品與出處 | 作者 |
| --- | --- | --- |
| 封面 | [海邊跑者](https://www.pexels.com/video/a-man-running-in-the-beach-shoreline-3191933/) | Pressmaster |
| 登入 | [場館晨光](https://www.pexels.com/photo/a-man-stretching-her-legs-6253174/) | Artem Podrez |
| 訓練進度 | [一只啞鈴](https://www.pexels.com/photo/a-close-up-shot-of-a-dumbbell-11618177/) | Hebert Santos |
| 今日選單 | [重量片與日光](https://www.pexels.com/photo/body-building-equipment-in-sunlight-and-shadow-16513602/) | Anete Lusina |
| 好友動態 | [舉重練習](https://www.pexels.com/photo/monochrome-photo-of-man-holding-barbell-2468356/) | Leon Mart |
| 新增動作 | [握住重量](https://www.pexels.com/photo/hand-gripping-dumbbell-in-dimly-lit-gym-37281143/) | Dishant Babariya |
| 我的紀錄 | [熱身時間](https://www.pexels.com/photo/a-woman-warming-up-8520305/) | KoolShooters |

短片 `public/club/shore.mp4` 經裁時、調成黑白及步幅接點交疊。1600 × 900，H.264，每秒 25 格，長 4.76 秒。`shore.webp` 來自同一段影像。其餘攝影等比輸出 640 和 1600 px 寬 WebP。`ClubPhoto` 同時提供固有尺寸、`srcSet`、`sizes`、替代文字和載入失敗狀態。新增圖片要一併維護 `public/credits.html` 和離線清單。

教學資料依原有的個別授權與審核狀態處理。保留「AI 輔助圖解」提示、影片連結、動作步驟和注意事項。教學圖必須完整呈現，不套用封面取景、遮罩或濾鏡。品牌和版面沒有使用生成圖片，也沒有把參考圖或 UI 做成貼圖。

### 字型與圖示

- [Yuji Boku](https://github.com/Kinutafontfactory/Yuji)、[Noto Sans TC](https://github.com/google/fonts/tree/main/ofl/notosanstc)、[Noto Serif TC](https://github.com/google/fonts/tree/main/ofl/notoseriftc)、[IBM Plex Sans](https://fontsource.org/fonts/ibm-plex-sans)、[Newsreader](https://fontsource.org/fonts/newsreader) 依 SIL Open Font License 1.1 使用，原文見 `public/fonts/*-OFL.txt`。後兩者是 Fontsource Variable 的拉丁字母版本。
- 功能圖示使用 [Lucide](https://lucide.dev/license)，見 `public/fonts/lucide-LICENSE.txt`。常用 16–22 px、線寬 1.7。器材圖示、手繪圈記、紙邊、時間軸和字標另用 SVG。
- 一般建置直接使用 WOFF2。介面改字時可從 Google Fonts 取得 `NotoSansTC[wght].ttf`、`NotoSerifTC[wght].ttf`、[YujiBoku-Regular.ttf](https://github.com/google/fonts/tree/main/ofl/yujiboku)。前兩者改名為 `NotoSansTC.ttf`、`NotoSerifTC.ttf`，放在專案外。安裝 `fonttools` 和 `brotli`，將 `pyftsubset` 放入 PATH，執行 `python3 scripts/subset-club-fonts.py /path/to/fonts /path/to/YujiBoku-Regular.ttf`。
- 若省略第二個參數，保留既有手寫字型。增加題字時務必更新 `brush` 字集。登入和日曆常用字放入 ui，教材及表單補字放入 book。勿用會員姓名或私人備註建立字集。

| 原始字型 | SHA-256 |
| --- | --- |
| Sans TC | `864727d210d54f2537bbe23b3a839436c3992af72de9322af5270897246bd44f` |
| Serif TC | `0077e18f57c6908f4a000969880940bdb0dad057c0e8d98b49dc364c3d1b09c6` |
| Yuji Boku | `94fda16384f3bdac24376a000c57e99abfa314961bd89ef27badfb7410322003` |

## 08　延續這本手冊的判斷

從委託人提供的日本雜誌、健身和字標圖板取材，觀察大字與人物之間的距離、重心與留白。可參照 [POPEYE](https://popeyemagazine.jp/) 的刊頭與篇幅、[BRUTUS](https://brutus.jp/) 的圖文索引、[Casa BRUTUS](https://casabrutus.com/) 的圖說位置，以及 [HOUYHNHNM](https://www.houyhnhnm.jp/) 的文字密度。頁面不使用圖板上的圖片、商標或整頁構圖。

1. 每頁先確定下一個動作。標題可以是按鈕，無需再放一排同義入口。
2. 以字級、空白、對齊和細線建立層級。避免反覆的彩色卡片、膠囊標籤、發光漸層、裝飾性圖示底座。
3. 讓運動者、器材和現場的光線帶出氣氛。不要用假刊號、假連勝、未經計算的熱量或補滿版面的口號。
4. 把大動作放在翻頁、落筆或狀態改變時。避免動畫阻塞、強制捲動或在每次輸入時重播。
5. 直接在元件和瀏覽器中工作。檢查不同長度的繁中字句、空課表、同日多場、缺圖、無網路及返回位置。比較時使用實際瀏覽器畫面。

## 09　工程界線與驗證

- `src/App.tsx` 負責導覽與資料範圍。`JournalCover`、`BrushTitle`、`TodayTraining` 負責封面與今日入口。各層樣式由 `src/main.tsx` 匯入，新增規則放到負責元件的檔案，動態偏好集中收束在 `motion.css`。
- v1.16.0 是功能與資料相容基準。保留 `#/guide`、訪客與會員儲存範圍、IndexedDB 照片、跨日選項、帳號隔離、備份格式和運動量計算。區分總訓練時間、計時總和、配重與輔助重量。不要從畫面上的文字反推紀錄。
- 以台北日期呈現當天紀錄。會員資格由伺服器判定。既有 Discord 通知和重送機制維持原邏輯。展示、開發與測試使用本機資料，勿展示私人紀錄或連接正式 webhook。
- `npm test` 檢查內容和資料邏輯，`npm run check` 檢查生成檔、型別與建置，`npm run test:browser` 測試端到端操作，`npm run build` 輸出生產套件。專案未設獨立 lint 指令。
- 瀏覽器驗收至少包括 320、375、390、430、768、1024、1280、1440、1920 px，另驗手機橫放和 760/761 px 切換。要檢查第一次開啟、連續加入、重排、完成一組、重新整理、跨日、離線、紀錄和備份。瀏覽器模擬不代表手機實機驗證。
