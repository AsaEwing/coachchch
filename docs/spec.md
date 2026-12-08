# coachchch — 規格書 v0.1.0

> **coachchch — coach, with an echo.** 每一組、每一次，都留下紀錄。
>
> 一個不需要帳號、不需要後端的健身訓練紀錄網站。私人教練可以管理多位學生的課表與實際訓練，學生也能切換成「無教練模式」自己記錄。
> 文件版本：2026-12-04 草案 r5（授權定案：AGPL-3.0-or-later）　｜　目標版本：0.1.0（MVP），0.2.0 預告
> r5 變更：新增 §16 授權、商標與貢獻（程式碼 AGPL-3.0-or-later、動作資料 CC0、商標政策、CLA），同步更新 §1、§5.2、§11.2、§14、§15。
> r4 變更：產品名定案為 coachchch（字尾 ch 重複，像回音），網址、副檔名、格式名稱、Schema 網址、repo 名稱同步更新；競品表加入 Rackside、Bar High、Barlog（§2.1）。
> r2 變更：重量改為「數值＋單位」原生儲存（§7.4、§13）、網域與託管（§11.3）、開源授權與動作庫來源（§5.2、§15）、回報機制改為 Google 表單 → GitHub 兩階段（§9）、補充開源與 AI 製作的同類產品調查（§2.1）

---

## 0. 目錄

1. 產品定位
2. 市場調查與可行性評估
3. 名詞定義
4. 使用模式與角色
5. 功能規格（0.1.0）
6. 資料儲存與專案檔
7. 1RM 推估規格
8. 匯出與匯入
9. 回報機制（Google 表單 → GitHub）
10. 多語系（i18n）
11. 技術架構
12. 非功能需求
13. 資料結構（Schema）
14. 版本規劃
15. 風險與待決事項
16. 授權、商標與貢獻
17. 參考資料

---

## 1. 產品定位

| 項目 | 內容 |
|---|---|
| 名稱 | **coachchch**：coach 加上重複的字尾 ch，像教練的聲音在場邊回響。全小寫書寫 |
| 一句話 | 教練用的離線訓練日誌：所有資料都在自己的裝置上，用一個檔案就能備份和搬家。 |
| 目標使用者 | ① 獨立私人教練（主要）　② 自主訓練者（無教練模式） |
| 不服務的對象 | 多位教練共用學生資料的健身房連鎖、需要即時雲端同步的線上教練事業 |
| 核心原則 | **No account, no server, your file.** 不設帳號、不設伺服器，資料以使用者自己保管的檔案為準 |
| 平台 | 網頁 PWA，支援 iPhone、iPad、Android、Windows、macOS、Linux 的瀏覽器 |
| 網址 | `https://coachchch.hui.art` |
| 語言 | 繁體中文（台灣，主要）、英文 |
| 收費與授權 | 免費、開源。程式碼 AGPL-3.0-or-later，動作資料 CC0，名稱與圖示受商標政策保護（§16） |

### 1.1 設計比喻：遊戲的本地存檔

- 平常的資料自動存在瀏覽器內，就像遊戲機的本機記憶體。
- 「匯出專案檔」相當於把存檔上傳到自己的雲端（iCloud Drive、Google Drive、OneDrive、LINE Keep、Email 等都可以）。
- 「匯入專案檔」就是從自己的雲端把存檔讀回來，可以在新裝置上使用，或還原舊進度。
- 系統會提醒「距離上次備份已經 N 天」，類似遊戲提醒你「尚未存檔」。

---

## 2. 市場調查與可行性評估

### 2.1 競品概覽

| 類別 | 代表產品 | 教練多學生 | 本地／離線 | 帳號 | 價格 | 與本案差異 |
|---|---|---|---|---|---|---|
| 雲端教練平台 | **Hevy Coach** | ✅ | ❌（雲端） | 需要 | 1–10 位學生 US$25／月；11–25 位 $50；26–50 位 $90；51–100 位 $160 | 功能完整，但需要訂閱、資料放在雲端 |
| 雲端教練平台 | **TrueCoach** | ✅ | ❌ | 需要 | 約 US$19.99–106.99／月，學生免費 | 評論普遍反映教練端手機 App 功能不足，排課表需要回到網頁版 |
| 雲端教練平台 | **CoachLog: Personal Trainer App**（COACHLOG LTD，英國；Google Play，下載數 50+，2026-10 更新） | ✅ | 離線記錄、連網後同步回雲端 | 需要 | 免費版不限學生數；Pro 加上範本、進階分析、資料匯出 | **與本案原暫名 CoachLog 同名、功能高度重疊**（現場記錄模式、超級組、課表範本、可用 WhatsApp 分享給學生）。差異在於它是雲端同步、收集健康資料，且資料匯出要付費。→ 本案已改名為 coachchch |
| **本地優先教練工具（最接近）** | **Rackside**（GitHub: madacgrav/rackside，iPhone + Apple Watch，原名 TrainMe，準備上架 App Store） | ✅ | ✅（資料只存在 iPhone，不用帳號、不上雲端） | 不需要 | — | **概念最接近的產品**：給獨立私人教練用，記錄學生、逐組紀錄、休息計時、進度追蹤。差異：只支援 iPhone（Android、電腦、平板網頁都不行），看不出支援教練與學生之間的檔案交換、無教練模式或繁中介面 |
| 本地優先個人紀錄 | Bar High、Barlog（皆為 iPhone、不需帳號、資料只存在裝置） | ❌ | ✅ | 不需要 | 免費＋內購 | 個人用；Bar High 也支援依健身房設定可用器材 |
| 雲端教練平台 | Trainzo | ✅ | ❌ | 需要 | — | 已經支援「每個動作各自選 kg 或 lb」，證明 §7.4 的設計符合實際需求 |
| 雲端教練平台 | My PT Hub、Trainerize、FitSW、QuickCoach | ✅ | ❌ | 需要 | 約 US$10–40／月起 | 同上，偏向線上教練的商業經營 |
| 個人紀錄（雲端） | **Hevy**、**Gymwork**、Strong | ❌ | 部分可離線 | 需要 | 免費加付費 | 個人用。Gymwork 有「Coach center」，但定位是教練販售課表，不是管理學生 |
| 個人紀錄（本地優先） | Logr、GymMane、Lift Banana、GymPaper、PearLift（開源）、MuscleBook.net（開源網頁、IndexedDB） | ❌ | ✅ | 不需要 | 免費或一次買斷 | **都只服務個人**，沒有多學生管理，也幾乎沒有教練與學生之間的檔案交換 |
| 本地優先教練工具 | 小熊教练（中國） | ✅ | ✅（資料存在教練手機） | — | 每月 ¥18 訂閱 | 重點是排課、扣課時與學員管理，**不記錄逐組訓練數據** |
| 台灣在地 | MoHot、TSCoach、GYMEFIT、各連鎖健身房的 App | 部分 | ❌ | 需要 | — | 多數綁定特定健身房或重點在預約扣課，且部分產品已停止更新 |
| 開源教練平台 | workout.cool（約 8.4k stars）、payload-training-app（MIT，Payload CMS + Next.js + PostgreSQL）、personal-trainer-planner（Next.js + PostgreSQL，2023 年後未更新） | ✅（部分） | ❌（都需要自架資料庫與伺服器） | 需要 | 免費（需自架） | 架構相反：教練得自己架伺服器才能用，不適合一般教練 |
| 開源自架個人紀錄 | wger（AGPL，Django）、openGym（自架，可多人與同步） | ❌ | 自架伺服器 | 需要 | 免費（需自架） | 偏向個人或家庭，不以教練帶學生為核心 |
| AI 製作（vibe coding） | Agent Arnold（用 Claude Code 製作的個人訓練紀錄＋AI 教練）、各種 Flask／Notion／低程式碼平台的個人追蹤器與教練範本 | ❌ 或雲端 | 多為雲端或自架 | 多數需要 | — | 多是個人工具或低程式碼平台的範本，沒有看到本地優先、多學生、可交換檔案的教練工具 |

### 2.2 市場缺口

把四個條件放在一起比對：

```
              教練多學生   逐組訓練紀錄   本地優先／免帳號   繁中
Hevy Coach        ✅            ✅               ❌             ❌(部分)
TrueCoach         ✅            ✅               ❌             ❌
Logr／GymMane     ❌            ✅               ✅             ❌
小熊教练          ✅            ❌               ✅             ❌(簡中)
Rackside(iPhone)  ✅            ✅               ✅             ❌
本案              ✅            ✅               ✅             ✅   ＋跨平台、檔案交換
```

最接近的是 Rackside（本地、教練多學生、逐組紀錄），但它只做 iPhone，也沒有繁中。目前沒有找到「跨平台（含 Android 與電腦）＋教練多學生＋本地優先＋專案檔交換＋繁中」的產品。開源的教練平台都需要伺服器與資料庫，其他本地優先的產品則多只服務個人。這就是本案的定位：**給「面對面帶課、不想付月費、在意學生隱私」的台灣獨立教練一個免費的本地工具。**

### 2.3 可行性評估

| 面向 | 評估 | 說明 |
|---|---|---|
| 技術 | ✅ 高 | 純前端 PWA 搭配 IndexedDB 是成熟做法，開源專案（MuscleBook.net、openGym）已經證明可行 |
| 跨平台 | ⚠️ 中高 | iOS Safari 的儲存清除政策與不支援 File System Access API 是主要限制，可以用設計補救（§6.3） |
| 開發成本 | ✅ | 不需要維運伺服器，靜態網站可免費託管（Cloudflare Pages／GitHub Pages）。維運成本約等於網域費用 |
| 隱私與法規 | ✅ 優勢 | 學生的身體資料與傷病史不經過開發者的伺服器，大幅降低個資法的負擔 |
| 商業化 | 不適用 | 已決定免費開源。成本只有網域（hui.art 已有），託管免費 |
| 擴散 | ⚠️ | 教練之間口耳相傳、學生交接檔案時順帶推廣、GitHub 開源社群，是主要的成長途徑 |
| 開源維護 | ⚠️ | 動作庫與翻譯可以由社群貢獻（§9），核心程式碼仍需要主要維護者 |
| 主要風險 | 資料遺失 | 使用者不備份、清除瀏覽器資料。必須把備份提醒做成核心功能（§6.4） |

**結論：** 技術上可行，市場上有明確缺口。最大挑戰在「讓使用者記得備份」與「在 iOS 上的資料存續」，兩者都列為 0.1.0 的必要功能。

---

## 3. 名詞定義

| 名詞 | 英文 | 定義 |
|---|---|---|
| 專案檔 | Project file | 一位教練或一位自主訓練者的全部資料，是單一 `.coachchch` 檔（JSON） |
| 學生 | Trainee | 教練名下的一位學員。無教練模式下只有「自己」一位 |
| 課程計畫 | Program | 一段完整的訓練規劃，例如「8 週增肌」 |
| 週 | Week | 課程計畫中的一週 |
| 訓練日 | Day / Session template | 某一週裡的一次訓練，例如「W1D2 下肢」 |
| 動作 | Exercise | 動作庫中的一個項目，例如「槓鈴背蹲舉」 |
| 動作安排 | Exercise slot | 訓練日中的一個動作，包含目標組數等設定 |
| 組 | Set | 一組，分成「目標（計畫）」和「實際（紀錄）」兩部分 |
| 超級組 | Superset group | 兩個以上的動作輪流進行，共用一個群組代號（A1、A2…） |
| 訓練紀錄 | Session log | 某天實際執行某個訓練日的紀錄 |
| e1RM | Estimated 1RM | 推估的一次最大反覆重量 |
| 器材設定檔 | Equipment profile | 某種器材的單位與可用重量（§7.4） |

---

## 4. 使用模式與角色

### 4.1 兩種模式（同一個網站，第一次開啟時選擇，之後可以在設定中切換）

| | 教練模式 Coach mode | 無教練模式 Solo mode |
|---|---|---|
| 學生數 | 多位 | 1 位（自己） |
| 學生清單畫面 | 有 | 隱藏 |
| 匯入學生檔 | 可以，合併進既有學生或新增學生 | 不適用 |
| 匯出給教練 | 不適用 | 可以，匯出「學生交換檔」 |
| 匯出單一學生 | 可以，用於交接或傳給學生 | 等同匯出全部 |

切換到教練模式時，原本的「自己」會成為第一位學生。

### 4.2 主要使用情境

1. **教練帶課（核心）：** 教練在場邊用手機打開學生今天的訓練日，每完成一組就填入實際重量、次數和 RPE，點「完成」後自動開始休息倒數。
2. **教練排課表：** 在平板或電腦上建立 8 週課程，用 %1RM 設定強度，系統依學生最新的 e1RM 換算成公斤數，然後匯出 PDF 或圖片傳到 LINE。
3. **學生自主訓練：** 學生在無教練模式下照著課表練習，練完匯出交換檔傳給教練。教練匯入後即可查看完成狀況。
4. **交接：** 學生換教練時，原教練匯出單一學生檔，新教練匯入。
5. **換手機：** 匯出專案檔存到雲端，新手機開啟網站後匯入。

---

## 5. 功能規格（0.1.0）

優先級：**P0** 為 MVP 必要，**P1** 為 0.1.x 內完成，**P2** 為有餘力再做。

### 5.1 學生管理（教練模式）

| ID | 功能 | 優先 |
|---|---|---|
| ST-1 | 新增、編輯、封存、刪除學生（刪除需要二次確認） | P0 |
| ST-2 | 學生基本資料：暱稱（必填）、性別、出生年、身高、體重、備註（目標、傷病史） | P0 |
| ST-3 | 學生清單：搜尋、依最近訓練日排序、顯示目前課程進度（例如 W3D2） | P0 |
| ST-4 | 體重與體脂紀錄（依日期記錄，用於趨勢圖） | P1 |
| ST-5 | 學生標籤或分組（例如「週一三五」） | P2 |

### 5.2 動作庫

| ID | 功能 | 優先 |
|---|---|---|
| EX-1 | 內建動作庫以 **free-exercise-db**（公有領域 Unlicense，800+ 個動作）為基礎，篩選出約 150–250 個常見動作作為 0.1.0 的預設清單，再自行補上繁中名稱。每個動作有中英文名稱、主要／次要肌群、器材、動作類型（複合或孤立）、預設重量類型。完整的 800+ 動作可以在「更多動作」中搜尋 | P0 |
| EX-2 | 依部位、器材、名稱搜尋（中英文都可以，支援部分字串） | P0 |
| EX-3 | 教練自訂動作，ID 以 `custom:` 開頭 | P0 |
| EX-4 | 自訂動作旁邊有「回報給開發者」按鈕，會帶出預填內容的 Google 表單（§9） | P0 |
| EX-5 | 動作的重量類型：`load`（外加重量）、`bodyweight`（自體重）、`bw_plus`（自體重加負重）、`assisted`（輔助，例如輔助引體）、`time`（時間）、`distance`（距離） | P0 |
| EX-6 | 單側動作標記（每側分開計算次數） | P1 |
| EX-7 | 官方動作庫更新時，偵測自訂動作是否和新的官方動作重複，並提供「合併為官方動作」 | P1 |
| EX-8 | 動作備註或示範影片連結（外部 URL） | P2 |
| EX-9 | 動作的預設單位與器材（§7.4），例如「啞鈴：lb」「史密斯機：kg」，可以依學生或健身房覆寫 | P0 |

**動作庫來源與授權：**

| 來源 | 授權 | 採用方式 |
|---|---|---|
| free-exercise-db（yuhonas） | Unlicense（公有領域） | ✅ 主要來源，公有領域可自由修改，與 AGPL 程式碼一起發布沒有衝突 |
| wger | 程式碼 AGPL；動作資料依每筆標示不同的 Creative Commons 授權（多為 CC-BY-SA） | ⚠️ 0.1.0 不採用。CC-BY-SA 有「相同方式分享」的要求，且需要逐筆標示作者。若之後要引入，放在獨立的資料檔，並在 App 內顯示作者與授權 |
| 社群回報（§9） | 貢獻者同意以 CC0 釋出 | ✅ 審核後加入 |

- 動作資料放在 repo 的 `data/exercises/`，以 CC0 釋出（與 Unlicense 相容），和 AGPL 授權的程式碼分開標示（§16）。
- 0.1.0 不附動作圖片。free-exercise-db 的圖片可以之後再評估（會增加 PWA 離線快取的體積）。

### 5.3 課表編輯

**結構：** 課程計畫 → 週 → 訓練日 → 動作安排 → 組

| ID | 功能 | 優先 |
|---|---|---|
| PG-1 | 建立課程計畫：名稱、週數、每週訓練日數、開始日期（選填） | P0 |
| PG-2 | 複製週、複製訓練日、複製整個計畫（也可以複製給另一位學生） | P0 |
| PG-3 | 課表範本：把計畫存成不屬於特定學生的範本，套用到任何學生 | P0 |
| PG-4 | 每組目標可設定：次數（固定值或範圍，例如 8–10）、重量（kg／lb，或 %1RM）、RPE 或 RIR（二選一）、休息秒數、備註 | P0 |
| PG-5 | 組的類型：熱身組、正式組、遞減組（drop set）、力竭組 | P0 |
| PG-6 | 超級組：把連續的動作設成同一組（A1／A2／A3），執行時輪流進行，最後一個動作完成後才開始休息 | P0 |
| PG-7 | 用 %1RM 寫課表時，依學生在該動作的「最新 e1RM」或「教練手動設定的 1RM」換算重量，再依該動作使用的器材設定檔取可用重量（§7.4），單位跟著器材走 | P0 |
| PG-8 | 快速填寫：「4×8 @ 75%」可一次產生 4 組 | P1 |
| PG-9 | 拖曳排序動作與組 | P1 |
| PG-10 | 漸進規則（M14 雙重漸進）：開始訓練時依上次同動作正式組與器材設定檔自動建議重量／次數並預填，僅適用於「正式組＋次數範圍＋明確重量」，不改動原課表；詳見 §14.1 M14 | P1 |
| PG-11 | 課表精靈：建立課程計畫時，可以選「用精靈建立」或「從空白開始」。精靈會問 4～5 題，推薦分化方式並可展開預覽每日動作，再產生可編輯的課程計畫草稿。不使用 AI，也不連網。支援 17 種分化（2 天：`full_body_2`、`upper_lower_2`；3 天：`full_body_3`、`upper_lower_full_3`、`ppl_3`、`cb_sa_l_3`；4 天：`upper_lower_4`、`ppl_full_4`、`torso_limbs_4`、`ul_glute_4`；5 天：`upper_lower_ppl_5`、`upper_lower_full_5`、`bro_5`；6 天：`ppl_ab_6`〔推薦〕、`ppl_6`、`cb_sa_l_6`、`upper_lower_6`）與 22 份單日範本（原有 10 份＋新增 `push-B`、`pull-B`、`legs-B`、`chest-back`、`shoulders-arms`、`chest`、`back`、`shoulders`、`arms`、`torso`、`limbs`、`lower-glute`） | P0 |

### 5.4 訓練紀錄（核心）

| ID | 功能 | 優先 |
|---|---|---|
| LG-1 | 從課程進度開始今天的訓練（系統自動帶出下一個尚未完成的訓練日），也可以手動選擇任一個訓練日，或開始一次「自由訓練」（不照課表） | P0 |
| LG-2 | 每組顯示「目標」並預填，教練只需要修改實際值：實際重量、實際次數、實際 RPE（選填）、備註 | P0 |
| LG-3 | 點擊勾選「完成」，自動開始休息倒數（震動或聲音提示，可以關閉） | P0 |
| LG-4 | 顯示上次同一動作的表現（例如「上次：80 kg × 8, 8, 7」） | P0 |
| LG-5 | 臨時加組、刪組、替換動作（例如器材被佔用），會保留原本的計畫供比對 | P0 |
| LG-6 | 狀態：未開始、進行中、完成、跳過；未完成的訓練可以保留到下次繼續 | P0 |
| LG-7 | 新的最佳 e1RM 或最佳重量時顯示 PR 標記 | P1 |
| LG-8 | 訓練整體備註，以及訓練時間（開始與結束時間自動記錄） | P1 |
| LG-9 | 螢幕保持開啟（Wake Lock API，有支援的瀏覽器才啟用） | P1 |
| LG-10 | 補登過去日期的訓練 | P1 |

**操作原則：** 一組的紀錄在正常情況下只需要點一下（目標值就是實際值時）。數字欄位使用數字鍵盤，並提供 +／− 微調按鈕（重量依器材設定檔跳到上一個或下一個可用重量，次數以 1 為單位）。

### 5.5 進度與統計

| ID | 功能 | 優先 |
|---|---|---|
| PR-1 | 每位學生的每個動作：e1RM 趨勢圖、最佳重量、訓練量（重量×次數）趨勢 | P0 |
| PR-2 | 課程完成度：已完成的訓練日／總訓練日、計畫與實際的達成率 | P0 |
| PR-3 | 歷史訓練列表（依日期） | P0 |
| PR-4 | 肌群每週訓練量（以組數計算） | P2 |

### 5.6 設定

| ID | 功能 | 優先 |
|---|---|---|
| SE-1 | 語言（繁中／英文）、**顯示單位**（kg／lb，用於統計圖與 e1RM）、器材設定檔（§7.4） | P0 |
| SE-2 | 1RM 公式選擇（§7） | P0 |
| SE-3 | 備份提醒天數（預設 7 天，可設 1–30 天或關閉） | P0 |
| SE-4 | 模式切換（教練／無教練） | P0 |
| SE-5 | 深色模式（預設跟隨系統） | P1 |
| SE-6 | 預設休息秒數、倒數提示音開關 | P1 |

---

## 6. 資料儲存與專案檔

### 6.1 儲存分層

```
┌──────────────────────────────┐
│ UI                           │
├──────────────────────────────┤
│ 工作副本：IndexedDB          │ ← 每次修改都即時寫入，資料只在這台裝置
├──────────────────────────────┤
│ 專案檔 .coachchch（JSON）     │ ← 使用者手動或半自動匯出，自己保管
└──────────────────────────────┘
        不會上傳任何伺服器
```

- 唯一需要連網的地方：第一次載入網站、更新網站版本，以及打開 Google 表單。
- 載入完成後可以**完全離線使用**（Service Worker 快取）。

### 6.2 專案檔格式：選擇 JSON，不使用 TOML

| 考量 | JSON | TOML |
|---|---|---|
| 瀏覽器原生解析 | ✅ `JSON.parse` | ❌ 需要額外函式庫 |
| 深層巢狀結構（計畫→週→日→動作→組） | ✅ 自然表達 | ⚠️ 深層的表格陣列（`[[a.b.c]]`）可讀性很差 |
| Schema 驗證 | ✅ JSON Schema 生態完整 | ⚠️ 較少 |
| AI 讀取 | ✅ 所有模型都熟悉 | ✅ |
| 手動編輯 | ⚠️ | ✅ |

**決定：** 專案檔使用不縮排的 JSON（UTF-8，尾端換行，縮小大型專案體積；匯入端同時相容有縮排的舊版 JSON）。附檔名為 `.coachchch`，內容就是 JSON，改成 `.json` 也能用任何編輯器開啟。

檔名預設為：`coachchch_<教練名>_<YYYY-MM-DD>.coachchch`

### 6.3 跨平台的存檔策略

| 平台 | 匯出 | 匯入 | 「綁定檔案、自動回存」 |
|---|---|---|---|
| Chrome／Edge 桌面版、Android Chrome | `showSaveFilePicker` 選擇位置 | 檔案選擇器 | ✅ 可以綁定一個檔案，每次修改後自動或手動「存回」（P1） |
| iOS／iPadOS（Safari 或主畫面 App） | 用 Web Share API 開啟分享選單 → 「儲存到檔案」（iCloud Drive）、LINE、Email；失敗時改用下載 | `<input type=file>` 可以從「檔案」App 選取 | ❌ 不支援，改用「備份提醒」 |
| Firefox、Safari（Mac） | 下載 | 檔案選擇器 | ❌ |

**iOS 資料存續（P0）：**
- 在 Safari 分頁中使用時，若七天沒有互動，瀏覽器可能清除網站資料；加到主畫面的 PWA 則不在此限。
- 因此 iOS 使用者第一次開啟時，要顯示「加入主畫面」的引導（含圖示說明），並在設定頁顯示目前是否以獨立 App 模式執行。
- 所有平台啟動時都呼叫 `navigator.storage.persist()` 申請持久儲存，並在設定頁顯示結果。
- manifest 的 `display` 必須設為 `standalone`。

### 6.4 備份提醒（P0）

- 記錄 `lastExportAt`（最後一次成功匯出的時間）和 `dirtySinceExport`（上次匯出後是否有修改）。
- 只有在「有未備份的修改」且「超過 N 天」時，才在首頁頂部顯示橫幅：
  > 📦 距離上次備份已經 9 天，期間有 12 筆新紀錄。［立即備份］［稍後提醒］
- 「稍後提醒」會延後 24 小時。
- 「N 筆新紀錄」是上次匯出後有新增或修改的實體數（學生、課表、訓練紀錄等），同一筆修改多次只算 1 筆。從未匯出時，天數從第一次修改起算。
- `backupReminderDays` 為 `null`（設定為關閉）時不顯示逾期橫幅與結束畫面提示，但下面的「首次備份提示」仍會出現一次。
- 每次訓練完成後，如果超過 N 天，也會在結束畫面提示一次。
- 首次建立專案滿 3 筆紀錄（已完成的訓練）且從未匯出時，主動提示第一次備份，並說明「資料只存在這台裝置」。此提示只出現一次。

### 6.5 匯入的行為

| 匯入檔案類型 | 行為 |
|---|---|
| 完整專案檔 | 選擇「取代目前資料」（預設，取代前會自動把目前資料下載成備份檔）或「合併」 |
| 學生交換檔（單一學生） | 用 `trainee.id` 比對：已存在就**合併**，不存在就新增學生 |
| 版本較舊的檔案 | 執行 migration（依 `schemaVersion` 逐版升級） |
| 版本較新的檔案 | 拒絕匯入，並提示使用者重新整理網站以取得最新版 |
| 解析失敗或 Schema 驗證失敗 | 顯示錯誤位置，不修改任何資料 |

**合併規則：** 所有實體都有 `id`（UUID v7）和 `updatedAt`。以 id 取聯集；同一個 id 兩邊都有時，`updatedAt` 較新的獲勝；被刪除的資料以 `deletedAt` 墓碑標記保留 90 天，避免舊檔案匯入時把已刪除的資料救回來。合併完成後顯示摘要（新增、更新、衝突各幾筆）。

### 6.6 加密（P0）

- 匯出時可以勾選「以密碼加密」。
- 使用 Web Crypto API：PBKDF2-SHA256（600,000 次迭代）推導金鑰，以 AES-256-GCM 加密。
- 加密後的檔案仍然是 JSON 外殼：

```json
{
  "format": "coachchch-encrypted",
  "version": 1,
  "kdf": { "name": "PBKDF2", "hash": "SHA-256", "iterations": 600000, "salt": "<base64>" },
  "cipher": { "name": "AES-GCM", "iv": "<base64>" },
  "data": "<base64 ciphertext>"
}
```

- 密碼至少 8 個字元，需輸入兩次確認。
- 匯出畫面明確警告：**忘記密碼就無法還原，開發者也無法協助。**
- IndexedDB 中的工作副本不加密（依賴裝置本身的鎖定）。0.2.0 再評估「App 鎖」功能。

---

## 7. 1RM 推估規格

### 7.1 公式（w = 重量，r = 實際次數）

| 公式 | 計算式 | 備註 |
|---|---|---|
| Epley（預設） | `w × (1 + r / 30)` | r = 1 時直接回傳 w |
| Brzycki | `w × 36 / (37 − r)` | r ≥ 37 時無意義，限制 r ≤ 12 |
| RPE 修正 | 有效次數 `r' = r + RIR`，其中 `RIR = 10 − RPE`，再代入使用者選擇的公式 | 有填 RPE 才套用，例如 100 kg × 5 @ RPE 8 → r' = 7 |

- 設定頁可以選擇 Epley 或 Brzycki，並勾選「有 RPE 時套用 RPE 修正」（預設開啟）。
- 統計頁可以切換顯示「兩種公式的平均值」。

### 7.2 計算規則

1. 只計算 `load` 和 `bw_plus` 類型、已完成、非熱身組的組。
   - `bw_plus` 以「學生體重 + 負重」計算，需要有體重紀錄，否則不計算。
2. 有效次數超過 12 時仍會計算，但標記為「低可信度」，在圖表中以空心點顯示。
3. **每次訓練的 e1RM** = 該次訓練中該動作所有合格組的最大值。
4. **學生的目前 e1RM**（用於 %1RM 換算）的優先順序：
   1. 教練手動設定的 1RM（可以設定有效期限）
   2. 最近 6 週內最高的每次訓練 e1RM
   3. 都沒有時，%1RM 的組會顯示「—」，並提示「請先記錄一次或手動設定 1RM」
5. 換算重量 = 先算出 `1RM × %`（單位換成該動作安排所用的單位），再依該器材設定檔取「最接近的可用重量」（§7.4）。
6. e1RM 在內部統一換成 kg 來比較與畫圖（1 lb = 0.45359237 kg），顯示時再依「顯示單位」換算。原始紀錄永遠保留使用者輸入的數值與單位。

### 7.4 重量單位與器材設定檔

**問題：** 同一間健身房裡，槓片可能是 kg，啞鈴卻是 lb，機器的配重片又是另一種刻度。如果統一換算成 kg 儲存，教練輸入「50 lb 啞鈴」後，檔案裡會變成 22.68 kg；下次顯示成 lb 時，可能會因為四捨五入變成 49.9 或 50.1，而且「上次重量」也無法對應到實際存在的啞鈴。

**決定：重量一律以「數值＋單位」原生儲存，絕不改寫使用者輸入的值。**

```jsonc
"actual": { "reps": 8, "load": { "value": 50, "unit": "lb" }, "rpe": 8 }
```

**器材設定檔（Equipment profile）：**

每個設定檔描述某種器材的單位，以及「實際能做出哪些重量」：

| 欄位 | 範例 | 說明 |
|---|---|---|
| `name` | 「A 健身房啞鈴」 | |
| `unit` | `lb` | |
| `mode` | `step`／`list`／`plates` | 等差刻度、列舉的清單，或用槓片組合計算 |
| `step` | 5 | `step` 模式：例如每 5 lb 一個啞鈴 |
| `list` | `[5,10,15,…,100]` | `list` 模式：例如機器配重片的實際刻度 |
| `bar` + `plates` | 槓 20 kg、槓片 `[{ weight: 25, pairs: 4 }, { weight: 1.25, pairs: 1 }, …]` | `plates` 模式：用來計算可以組出的總重（0.1.x 加上「槓片配置提示」） |

- 內建幾個預設檔：`kg 槓鈴（2.5 進位）`、`lb 槓鈴（5 進位）`、`kg 啞鈴（2 進位）`、`lb 啞鈴（5 進位）`、`機器（自訂）`。
- 綁定方式（後者優先）：動作的預設器材 → 學生的覆寫（例如某位學生在另一間健身房） → 課表中個別動作安排的覆寫 → 執行當下臨時切換。
- 執行訓練時，單位顯示在每個重量欄位旁，點一下就能切換 kg／lb；切換時**不會換算已經輸入的數字**，只會改變單位標籤（因為使用者是在描述器材上寫的數字）。
- 「上次表現」以當時記錄的單位顯示。如果這次換了不同單位的器材，旁邊會用小字附上換算值（例如「上次 50 lb（≈22.7 kg）」）。
- %1RM 換算後，取器材設定檔中「最接近且不超過」的可用重量（可在設定改成「最接近」）。

### 7.3 介面

- 紀錄畫面中，每組完成後在右側淡色顯示該組的 e1RM。
- 動作的歷史頁面：e1RM 折線圖（每次訓練一個點），並標示 PR。
- 獨立的 1RM 計算器頁面：輸入重量、次數和 RPE，顯示兩種公式的結果，以及 50%–100% 的換算表。

### 7.5 徒手動作的體重係數（用於總訓練量計算）

總訓練量為即時計算值（不存檔），只計入已完成的正式組（熱身組與 `time`／`distance` 類動作不計入）。針對徒手相關動作，在內建動作庫（`data/exercises/*.json`）提供選填 `bodyweightFactor`（0–1.2），計算方式為：

- 徒手（`bodyweight`）：`體重 × 係數 × 次數`
- 負重徒手（`bw_plus`）：`(體重 × 係數 + 額外負重) × 次數`
- 輔助徒手（`assisted`）：`max(0, 體重 × 係數 − 輔助重量) × 次數`
- 自訂動作一律使用 `1.0`（不修改專案檔自訂動作結構）。

| 動作類型 | 體重係數 | 出處／性質 |
|---|---|---|
| 標準伏地挺身（含寬距／窄距／爆發式） | `0.64` | 測力板實測（Ebben et al., 2011, *J Strength Cond Res*） |
| 跪姿伏地挺身 | `0.49` | 測力板實測（Ebben et al., 2011） |
| 上斜伏地挺身 | `0.41` | 測力板實測（Ebben et al., 2011） |
| 下斜伏地挺身（腳墊高） | `0.72` | 測力板實測（Ebben et al., 2011） |
| 引體向上、反手引體向上 | `1.00` | 全身懸吊自重 |
| 雙槓撐體（胸／三頭） | `0.95` | 依人體體段質量比例推估（**推估值**，扣除前臂與手掌） |
| 下肢徒手（徒手深蹲、弓箭步、登階等） | `0.85` | 依人體體段質量比例推估（**推估值**，扣除小腿與足部） |
| 其他徒手動作（預設） | `1.00` | 預設值 |

---

## 8. 匯出與匯入

### 8.1 匯出格式一覽

| 格式 | 內容 | 用途 | 優先 |
|---|---|---|---|
| `.coachchch`（JSON） | 完整專案或單一學生 | 備份、搬家、交接 | P0 |
| PDF | 課表（可選擇範圍：整個計畫、某週、某天） | 列印、正式交付給學生 | P0 |
| PNG 圖片 | 某天或某週的課表，手機直式版面 | 傳到 LINE | P0 |
| XLSX | 一個工作表一個欄位結構（課表、訓練紀錄、e1RM 歷史） | 教練自己用 Excel 分析 | P1 |
| CSV | 訓練紀錄的扁平格式（一列一組） | 通用分析、匯入其他 App | P0 |
| **Markdown（AI 用）** | 結構化的純文字摘要加 YAML front matter | 貼給 ChatGPT／Claude 等 AI 分析 | P0 |

### 8.2 AI 友善格式

目標：使用者可以直接把檔案或文字貼給 AI，請它分析訓練狀況或調整課表。AI 不需要另外的說明就能正確理解內容。

**(a) Markdown 匯出（`*.ai.md`）：**

```markdown
---
format: coachchch-ai-export
schema_version: 1
exported_at: 2026-12-04T21:30:00+08:00
units: { display: kg, note: "loads are recorded in their original unit (kg or lb) as shown in each row; e1RM is in kg" }
e1rm_formula: epley_rpe_adjusted
trainee: { nickname: 小明, sex: M, birth_year: 1998, height_cm: 175, bodyweight_kg: 72 }
---

# 訓練紀錄：小明（2026-11-01 ~ 2026-12-04）

## 目前課程計畫：8 週增肌（進度 W5D1 / W8D3）

## 2026-12-02（W4D3 下肢）
| 動作 | 組 | 目標 | 實際 | RPE | e1RM |
|---|---|---|---|---|---|
| 槓鈴背蹲舉 Barbell Back Squat | 1 | 5 × 100 kg @8 | 5 × 100 kg | 8 | 123.3 |
...

## 各動作 e1RM 趨勢
| 動作 | 11/04 | 11/11 | 11/18 | 11/25 | 12/02 |
...
```

- 動作名稱同時列出中英文，降低 AI 誤判。
- 表格欄位固定；重量一律帶單位（例如 `100 kg`、`50 lb`），因為同一份紀錄可能混用 kg 與 lb；e1RM 欄統一為 kg。

**(b) JSON Schema：**
- 網站以靜態檔案提供 `https://coachchch.hui.art/schema/coachchch.v1.schema.json`，專案檔的 `$schema` 欄位指向這裡。
- 每個欄位都有 `description`（英文），讓 AI 或其他程式讀取 JSON 時能理解語意。
- 匯出選單提供「複製 AI 分析提示詞」：預先寫好一段提示詞，說明檔案格式並附上資料，使用者複製後直接貼給 AI。

**(c) CSV 欄位（一列一組，P0）：**

```
date,trainee,program,week,day,exercise_id,exercise_zh,exercise_en,set_index,set_type,superset,target_reps,target_load,target_unit,target_pct1rm,target_rpe,actual_reps,actual_load,actual_unit,actual_load_kg,actual_rpe,e1rm_kg,completed,note
```

`actual_load` + `actual_unit` 是原始值，`actual_load_kg` 是方便分析的換算欄位。

### 8.3 課表的 PDF 與圖片版面

- 上方：學生暱稱、計畫名稱、週次／日次、日期、教練名稱（選填）。
- 動作表格：序號（超級組以 A1、A2 表示）、動作名稱、組數×次數、重量（帶單位；%1RM 會同時顯示依器材設定檔換算後的重量）、RPE、休息時間、備註。
- 下方保留空白欄位，學生印出後可以手寫實際重量與次數（可選）。
- 圖片版：寬 1080 px 的直式版面，適合手機閱讀。
- 實作方式：PDF 使用列印專用 CSS 加 `window.print()`，或改用 jsPDF 以確保各平台一致；圖片使用 html-to-image 一類的函式庫。

### 8.4 學生交換檔

- 本質是只包含一位學生的專案檔：`scope: "trainee"`。
- 包含：學生資料、指派給該學生的課程計畫、訓練紀錄，以及其中用到的自訂動作。
- 無教練模式匯出時，`exportedBy.mode = "solo"`。

---

## 9. 回報機制（Google 表單 → GitHub）

App 本身不建立任何後端。回報分兩個階段演進，App 端只需要修改設定檔 `config/feedback.json`，不需要改程式。

### 9.1 兩種回報

| 回報 | 入口 | 預填欄位 |
|---|---|---|
| ① 新增動作建議 | 自訂動作旁的「回報」按鈕、動作庫頁底部 | 中文名稱、英文名稱（選填）、主要肌群、器材、動作類型、重量類型、單側與否、App 版本、語言 |
| ② 功能建議與問題回報 | 設定 → 意見回饋 | App 版本、語言、平台（從 User-Agent 簡化）、是否為主畫面 App 模式 |

**共通原則：**
- 預填內容**絕對不包含**學生資料或訓練數據。
- 一律開啟新分頁，讓使用者看到所有內容，由使用者自己按下送出。
- 表單底部註明：動作建議送出後，同意以 CC0 釋出，供所有人使用。

### 9.2 第一階段（0.1.0）：Google 表單

- 使用 Google 表單的預填連結（`entry.xxxx=` 參數）。
- 建議用**專案專用的 Google 帳號**（例如 `coachchch.project@…`）建立表單和回覆試算表，不要用個人帳號。之後有其他維護者時，可以把表單的協作權限加給他們，或直接交接帳號，不會牽扯到你的個人信箱。
- 書回每次整理回覆試算表 → 手動把動作加到 `data/exercises/` → 發布新版。

### 9.3 第二階段（開源之後）：以 GitHub 為中心

```
        ┌──────────────────────┐
App ──▶ │ 有 GitHub 帳號？       │
        └─────┬───────────┬────┘
              是           否
              ▼            ▼
  GitHub Issue Form    Google 表單（保留）
   （預填 URL）            │
              │            ▼
              │   Google Apps Script（表單送出觸發）
              │   用權限最小化的 token 自動建立 Issue
              ▼            ▼
        GitHub Issue：label = exercise-request
              │
              ▼
   維護者審核 → 轉成 PR（修改 data/exercises/*.json）
              │
              ▼
   GitHub Actions 自動檢查 → 合併 → 部署新版
```

**(a) GitHub Issue Forms**
- 在 repo 建立 `.github/ISSUE_TEMPLATE/exercise-request.yml` 與 `feature-request.yml`、`bug-report.yml`。
- Issue Form 的每個欄位都有 `id`，可以透過 `issues/new?template=exercise-request.yml&name_zh=…&equipment=…` 這種網址預填，所以 App 端只要組出網址即可，跟 Google 表單的做法一樣。
- 缺點：需要 GitHub 帳號，多數教練沒有，所以 Google 表單要保留。

**(b) Google 表單自動轉成 GitHub Issue**
- 在表單綁定的 Apps Script 中設定「表單送出時」觸發器，呼叫 GitHub REST API 建立 Issue。
- 使用 **fine-grained personal access token**（只授權這個 repo 的 Issues 讀寫權限），或建立一個 GitHub App。Token 存在 Apps Script 的「指令碼屬性」，不寫在程式碼裡。
- 建立的 Issue 自動加上 `exercise-request`、`from-google-form` 標籤，內文用固定格式（YAML 區塊），方便後續用程式轉換。
- 這段程式碼也放進 repo（`tools/apps-script/`），讓接手的維護者可以重建。

**(c) 審核與合併**
- 動作資料一個動作一個檔案：`data/exercises/<id>.json`，減少 PR 衝突。
- `CODEOWNERS` 設定 `data/exercises/` 需要動作庫維護者核准。
- GitHub Actions 在 PR 上自動檢查：
  - 是否符合 JSON Schema
  - `id` 不重複、符合命名規則（snake_case）
  - 中英文名稱都有填
  - 與既有動作的名稱相似度（避免重複，例如「啞鈴臥推」與「啞鈴平板臥推」）
- 進階貢獻者可以直接開 PR 新增動作，跳過 Issue。
- 合併到 `main` 後自動部署，動作庫版本號 `libraryVersion` 加一。App 偵測到新版動作庫時，對使用者的自訂動作執行 EX-7 的合併提示。

**(d) 翻譯貢獻**
- `locales/*.json` 同樣開放 PR。0.2.0 之後若社群規模夠大，可以評估 Weblate 等翻譯平台。

### 9.4 動作對應回報（v0.2.0）

- 入口：設定 › 資料 › **回報動作對應**（路由 `/settings/exercise-report`）。
- 資料來源：
  1. **動作對應**：專案內活著的 `importAliases`。若指向自訂動作（`custom:<uuid>`），不輸出 UUID，改以自訂動作名稱並標示為「自訂」。
  2. **自訂動作**：專案內活著的 `customExercises`，來源由裝置端 `kv.customExerciseOrigins` 與既有 `importAliases` 推導（`hevy`／`gymwork`／`manual`），不更動專案檔結構、不升 `schemaVersion`。
  3. **比對不到的名稱**：文字匯入時最終選擇為「建立自訂動作」或「略過」的外部名稱，保存在裝置端 `kv.unmatchedImportNames`（去重、FIFO 上限 200 筆、不寫入專案檔、一鍵清除資料時一併刪除）。
- 輸出格式（Markdown＋內嵌機器可讀 JSON v1）：
  - Markdown 第一行固定為 `<!-- coachchch exercise report v1 -->`，接著為 App 版本與已勾選之區塊表格（動作對應、自訂動作、比對不到的名稱；空白區塊省略，儲存格跳脫 `|` 與換行）。
  - 結尾以 `<details><summary>機器可讀資料</summary>` 包住精簡 JSON：
    ```json
    {
      "v": 1,
      "app": "<commit>",
      "aliases": [
        { "source": "hevy", "name": "等側划船 （訓練機）", "exerciseId": "machine_iso_row" },
        { "source": "hevy", "name": "單臂飛鳥", "customName": "單臂飛鳥" }
      ],
      "custom": [
        { "name": "坐姿斜下拉划船", "equipment": "cable", "muscles": ["lats"], "origin": "hevy" }
      ],
      "unmatched": [
        { "source": "hevy", "name": "單臂飛鳥" }
      ]
    }
    ```
- 送出方式：全程在裝置上組裝，**絕不呼叫 GitHub API 或任何網路請求**。完整編碼後 URL 未超過 `GITHUB_URL_LIMIT`（8000 字元）時，透過新分頁開啟預填之 GitHub Issue（`labels=exercise-report`）；超過上限時引導使用者複製文字並開啟僅帶標題與標籤的空白 Issue。
- 隱私邊界：報告僅允許包含動作名稱、器材、主要肌群、來源 App 與內建 `exerciseId`，**嚴禁包含**學生姓名、教練名稱、重量、次數、日期、紀錄 ID 或自訂動作 UUID。

---

## 10. 多語系（i18n）

- 介面字串使用 key-value 字典（`locales/zh-TW.json`、`locales/en.json`），開發者只需要維護繁中版本，英文版由 AI 翻譯後人工確認。
- 動作庫每個動作都有 `name: { "zh-TW": "...", "en": "..." }`。
- 自訂動作只要求填寫使用者目前語言的名稱，另一個語言選填，未填時顯示原文。
- 數字、日期依語系格式化（`Intl.NumberFormat`／`Intl.DateTimeFormat`）。
- 匯出的課表 PDF 和圖片依介面語言產生；AI 用的 Markdown 匯出一律同時列出中英文動作名稱。
- 翻譯工作流程：新增繁中字串 → 交給 Claude 批次翻譯 → 產生 `en.json` 差異 → 人工確認後合併。用術語表（RPE、RIR、e1RM、Superset 等）固定專有名詞的譯法。

---

## 11. 技術架構

### 11.1 建議技術組合

| 層 | 選擇 | 理由 |
|---|---|---|
| 語言 | TypeScript | 型別安全，資料模型複雜 |
| 框架 | **React + Vite**（SPA，不需要 SSR） | 開源後的貢獻者最多人熟悉，AI 寫程式工具對 React 的支援也最成熟；Vite 有 Cloudflare 官方外掛 |
| UI | Tailwind CSS 加上無樣式元件庫（例如 Radix） | 方便做出大按鈕、適合單手操作的介面 |
| 本地資料庫 | IndexedDB，搭配 Dexie.js | 支援查詢、索引、交易與 schema 版本 |
| PWA | vite-plugin-pwa（Workbox） | 離線快取與自動更新 |
| 驗證 | Zod，並從同一份定義產生 JSON Schema | 匯入驗證和 Schema 文件保持同步 |
| 圖表 | uPlot 或 Chart.js | 體積小、手機效能好 |
| 匯出 | SheetJS（XLSX）、jsPDF 或列印 CSS、html-to-image | |
| 加密 | Web Crypto API（原生） | 不需要額外依賴 |
| i18n | 自製輕量字典，或使用 i18next | |
| 託管 | Cloudflare（見 §11.3） | 免費、有 CDN |
| 測試 | Vitest（1RM 計算、合併、migration）、Playwright（主要流程，包含 WebKit） | |

### 11.2 模組劃分

```
src/
  domain/        # 純邏輯：型別、1RM 計算、%換算、合併、migration（100% 單元測試）
  storage/       # Dexie 資料表、匯入匯出、加密
  features/
    trainees/    programs/    logging/    progress/    exercises/    settings/
  export/        # pdf, image, xlsx, csv, markdown-ai
  i18n/
  pwa/
public/
  schema/coachchch.v1.schema.json
data/
  exercises/<id>.json         # 一個動作一個檔案（CC0）；建置時合併成 library.json
  equipment-profiles.json     # 內建器材設定檔
.github/
  ISSUE_TEMPLATE/             # exercise-request.yml、feature-request.yml、bug-report.yml
  workflows/                  # 驗證動作庫、測試、部署
tools/
  apps-script/                # Google 表單 → GitHub Issue
  import-free-exercise-db/    # 從 free-exercise-db 轉換、篩選的腳本
LICENSE                       # AGPL-3.0-or-later（程式碼）
data/LICENSE                  # CC0-1.0（動作資料）
TRADEMARK.md                  # 商標政策（§16.3）
CONTRIBUTING.md               # 貢獻指南與 CLA 說明（§16.4）
CLA.md                        # 個人貢獻者授權協議
```

### 11.3 網域與託管

**網域：`coachchch.hui.art` 可以使用。**
- ⚠️ **Cloudflare Workers 自訂網域限制：** Workers 的 Custom Domain 要求**主網域的 DNS Zone 必須託管在 Cloudflare 上**，僅在外部 DNS 服務商手動新增 CNAME 記錄**無效**。將 `hui.art` 的 DNS Zone 託管至 Cloudflare 後，新增 Custom Domain 時 Cloudflare 會自動建立記錄並核發憑證。
- ⚠️ **上線後不要再更換網域。** 瀏覽器內的資料（IndexedDB）綁定在網域上，換網域等於所有使用者的工作副本都看不到了，只能請大家匯出再匯入。所以正式公開前就要確定網址，`*.workers.dev` 預設網址以 `"workers_dev": false` 停用（或轉址到正式網域），避免有人在預設網址上累積資料。
- 未來如果要換成獨立網域，App 需要提供「搬家精靈」：在舊網域匯出 → 自動開啟新網域 → 匯入。

**Cloudflare 產品的選擇：**
- Cloudflare 目前建議新專案使用 **Workers 靜態資源（Workers Static Assets）**，新功能都在 Workers 上推出。Pages 仍然完全支援、也可以使用。
- 本專案是純靜態 SPA，兩者都能用。**建議用 Workers 靜態資源（只放靜態檔案，不寫 Worker 程式）**，設定只需要一個 `wrangler.jsonc`：

```jsonc
{
  "name": "coachchch",
  "compatibility_date": "2026-12-04",
  "workers_dev": false,
  "previews": {},
  "assets": {
    "directory": "./dist",
    "not_found_handling": "single-page-application"
  }
}
```

- 部署：GitHub 推送到 `main` → Cloudflare 自動建置部署；PR 會透過 `"previews": {}` 產生預覽網址。
- 兩種方式的靜態請求都免費，不需要付費方案。

---

## 12. 非功能需求

| 項目 | 要求 |
|---|---|
| 離線 | 第一次載入後，所有功能（Google 表單除外）都能在飛航模式下使用 |
| 效能 | 中階手機首次載入 3 秒內可以操作；記錄一組的回應時間低於 100 ms |
| 資料量 | 30 位學生 × 2 年紀錄（約 10 萬組）時，專案檔（未壓縮）小於 30 MB，操作不卡頓 |
| 響應式 | 最小寬度 360 px；平板與桌機使用雙欄版面（左邊列表、右邊內容） |
| 觸控 | 主要按鈕至少 44×44 pt，可以單手操作 |
| 無障礙 | 對比度符合 WCAG AA，支援鍵盤操作（桌機） |
| 隱私 | 不使用任何分析、追蹤或第三方 Cookie。網站 CSP 只允許自己的網域；Google 表單以新分頁開啟 |
| 資料安全 | 任何破壞性操作（取代匯入、刪除學生、清除資料）執行前都會自動下載一份備份 |
| 相容性 | iOS Safari 16.4+、Android Chrome 最近兩個主要版本、桌面版 Chrome／Edge／Firefox／Safari 最近兩個主要版本 |

---

## 13. 資料結構（Schema v4）

共通欄位：每個實體都有 `id`（UUID v7）、`createdAt`、`updatedAt`（ISO 8601），可選的 `deletedAt`。

```jsonc
{
  "$schema": "https://coachchch.hui.art/schema/coachchch.v4.schema.json",
  "format": "coachchch",
  "schemaVersion": 4,
  "appVersion": "0.1.0",
  "scope": "project",            // "project" | "trainee"
  "exportedAt": "2026-12-04T21:30:00+08:00",
  "exportedBy": { "mode": "coach", "name": "呆拿教練" },

  "settings": {
    "mode": "coach",               // "coach" | "solo"（§4.1），匯出時寫入 exportedBy.mode
    "ownerName": "呆拿教練",        // 選填；匯出時寫入 exportedBy.name，也用於檔名
    "locale": "zh-TW",
    "displayUnit": "kg",           // 統計圖與 e1RM 的顯示單位，不影響原始紀錄
    "pctRounding": "floor",        // %1RM 換算取可用重量："floor"（不超過）| "nearest"
    "e1rmFormula": "epley",        // "epley" | "brzycki"
    "e1rmUseRpe": true,
    "backupReminderDays": 7,         // 1–30；null 表示關閉逾期提醒
    "weeklyMuscleTargets": { "chest": 12 }  // 選填；全體預設每週肌群目標組數（未列群組走內建預設 10/6/4）
  },

  "equipmentProfiles": [
    { "id": "builtin:kg_barbell", "name": "kg 槓鈴", "unit": "kg", "mode": "plates",
      "bar": 20, "plates": [ { "weight": 25, "pairs": 4 }, { "weight": 20, "pairs": 1 }, { "weight": 15, "pairs": 1 },
                              { "weight": 10, "pairs": 1 }, { "weight": 5, "pairs": 1 }, { "weight": 2.5, "pairs": 1 },
                              { "weight": 1.25, "pairs": 1 } ] },
    { "id": "01JF...", "name": "A 健身房啞鈴", "unit": "lb", "mode": "step",
      "min": 5, "max": 100, "step": 5 },
    { "id": "01JF...", "name": "A 健身房腿推機", "unit": "lb", "mode": "list",
      "list": [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120] }
  ],

  "customExercises": [
    {
      "id": "custom:01JF...",
      "name": { "zh-TW": "地雷管單臂推", "en": "Landmine Single-arm Press" },
      "primaryMuscles": ["shoulders"],
      "secondaryMuscles": ["triceps", "chest"],
      "equipment": ["barbell", "landmine"],
      "mechanic": "compound",       // "compound" | "isolation"
      "loadType": "load",          // load | bodyweight | bw_plus | assisted | time | distance
      "defaultEquipmentProfileId": "builtin:kg_barbell",
      "unilateral": true,
      "reportedAt": null
    }
  ],

  "trainees": [
    {
      "id": "01JF...",
      "nickname": "小明",
      "sex": "M", "birthYear": 1998, "heightCm": 175,
      "notes": "右膝舊傷，避免深蹲到底",
      "archived": false,
      "bodyMetrics": [ { "date": "2026-12-01", "bodyweight": { "value": 72.0, "unit": "kg" }, "bodyFatPct": 18 } ],
      "manual1RM": [ { "exerciseId": "bb_back_squat", "load": { "value": 130, "unit": "kg" }, "date": "2026-11-01", "validUntil": "2027-01-31" } ],
      "equipmentOverrides": [ { "exerciseId": "db_bench_press", "equipmentProfileId": "01JF..." } ],
      "weeklyMuscleTargets": { "quadriceps": 12 }  // 選填；該學生專用每週肌群目標（未列群組沿用 settings 預設）
    }
  ],

  "programs": [
    {
      "id": "01JF...",
      "traineeId": "01JF...",        // null 表示範本
      "isTemplate": false,
      "name": "8 週增肌",
      "startDate": "2026-11-03",
      "weeks": [
        {
          "id": "...", "index": 1, "note": "適應週",
          "days": [
            {
              "id": "...", "index": 1, "name": "下肢",
              "slots": [
                {
                  "id": "...", "order": 1,
                  "exerciseId": "bb_back_squat",
                  "supersetGroup": null,      // 例如 "A"，同一群組的動作輪流進行
                  "equipmentProfileId": null, // null = 依動作預設 → 學生覆寫
                  "note": "",
                  "sets": [
                    {
                      "id": "...", "index": 1, "type": "working",  // warmup | working | drop | failure
                      "target": {
                        "reps": { "min": 5, "max": 5 },
                        "load": null,               // 例如 { "value": 60, "unit": "kg" }，與 pct1RM 二選一
                        "pct1RM": 75,
                        "rpe": 8, "rir": null,
                        "restSec": 180,
                        "durationSec": null,        // time／distance 類動作用，例如棒式 60 秒
                        "distance": null,           // 例如 { "value": 5, "unit": "km" }
                        "note": ""
                      }
                    }
                  ]
                }
              ]
            }
          ]
        }
      ]
    }
  ],

  "sessions": [
    {
      "id": "01JF...",
      "traineeId": "01JF...",
      "programId": "01JF...", "weekId": "...", "dayId": "...",   // 自由訓練或文字匯入時為 null
      "title": "下肢推拉",           // 選填；自由訓練或匯入紀錄的標題
      "date": "2026-12-02",
      "startedAt": "2026-12-02T19:05:00+08:00",  // 時間未知時為 null
      "endedAt": "2026-12-02T20:10:00+08:00",    // 尚未結束或匯入未含結束時間時為 null
      "durationMin": 65,             // 選填；外部匯入附帶的總時長（分鐘），不推算 endedAt
      "status": "completed",         // planned | in_progress | completed | skipped
      "bodyweight": { "value": 72.0, "unit": "kg" },
      "note": "",
      "entries": [
        {
          "id": "...",
          "slotId": "...",             // 對應課表上的動作安排；臨時新增時為 null
          "exerciseId": "bb_back_squat",
          "substitutedFrom": null,     // 替換動作時記錄原本的 exerciseId
          "supersetGroup": null,
          "equipmentProfileId": "builtin:kg_barbell",   // 當下實際使用的器材
          "sets": [
            {
              "id": "...", "plannedSetId": "...", "type": "working",
              "target": { "reps": 5, "load": { "value": 97.5, "unit": "kg" }, "rpe": 8 },  // 紀錄當下的快照
              "actual": { "reps": 5, "load": { "value": 100, "unit": "kg" }, "rpe": 8 },
              "completed": true,
              "completedAt": "2026-12-02T19:20:31+08:00",
              "note": ""
            }
          ]
        },
        {
          "id": "...", "slotId": null, "exerciseId": "run_outdoor",   // distance 類動作範例
          "substitutedFrom": null, "supersetGroup": null, "equipmentProfileId": null,
          "sets": [
            {
              "id": "...", "plannedSetId": null, "type": "working", "target": null,
              "actual": { "reps": null, "load": null, "rpe": 6,
                          "durationSec": 1690, "distance": { "value": 5, "unit": "km" } },
              "completed": true, "completedAt": "2026-12-02T20:05:00+08:00", "note": ""
            }
          ]
        }
      ]
    }
  ],

  "importAliases": [
    {
      "id": "01JF...",
      "source": "hevy",              // "hevy" | "gymwork"
      "externalName": "incline bench press",  // 正規化後的外部動作名稱
      "exerciseId": "bb_incline_bench_press",
      "createdAt": "2026-12-04T21:20:00+08:00",
      "updatedAt": "2026-12-04T21:20:00+08:00"
    }
  ],

  "meta": {
    "lastExportAt": "2026-12-04T21:30:00+08:00"
  }
}
```

**設計重點：**
- 訓練紀錄保存當下的**目標快照**，之後修改課表也不會影響歷史的「計畫與實際」比對。
- e1RM 不存在檔案中，每次由實際數據計算，避免公式變更後資料不一致（可以在記憶體中快取）。
- 所有重量（含體重、手動 1RM）都是 `{ value, unit }` 物件，**保存使用者輸入的原始數值與單位，從不改寫**。需要比較或計算時才在記憶體中換算成 kg（§7.4）。
- 器材設定檔是專案資料的一部分，會跟著專案檔與學生交換檔一起匯出（學生交換檔只包含用到的設定檔）。
- 內建動作的 ID 是穩定的 snake_case 英文（`bb_back_squat`），永不重複使用。
- **時間與距離：** 組的 `target`（課表與紀錄快照）和 `actual` 都可以有 `durationSec`（整數秒）與 `distance`（`{ value, unit }`，unit 為 `"m" | "km" | "mi"`）。兩個欄位可省略或為 `null`，與次數、重量並存（例如農夫走路：重量＋距離）。
  - `time` 類動作（棒式、靜態懸吊）主要記 `durationSec`；`distance` 類動作（跑步、划船機、騎車）記 `distance`，可再加 `durationSec`。
  - 距離與重量相同：**保存原始數值與單位，從不改寫**，計算時才換算成公尺（1 mi = 1609.344 m）。
  - 配速（每公里／每英里秒數）與速度不存檔，每次由 `durationSec` 與 `distance` 計算，與 e1RM 相同。
  - time／distance 類動作不計算 e1RM（§7.2）。

---

## 14. 版本規劃

### 0.1.0 — MVP
- 教練模式與無教練模式
- 學生管理、動作庫加上自訂動作、課表編輯（計畫→週→日→動作→組、超級組、%1RM）、課表精靈（PG-11）
- 訓練紀錄、休息倒數、上次表現
- e1RM（Epley／Brzycki／RPE 修正）與趨勢圖
- 重量原生單位（kg／lb 混用）與器材設定檔（step／list 模式）
- IndexedDB 工作副本、專案檔匯出匯入、學生交換檔與合併、加密、備份提醒、iOS 加入主畫面引導
- 匯出：`.coachchch`、PDF、PNG、CSV、AI Markdown
- Google 表單回報（動作與功能）
- 繁中與英文
- 以 free-exercise-db 為基礎的動作庫（約 150–250 個常用動作加上繁中名稱）
- GitHub 公開 repo（AGPL-3.0-or-later，含 TRADEMARK.md、CONTRIBUTING.md、CLA）、Issue Forms、動作庫的 CI 驗證，部署到 `coachchch.hui.art`

### 0.1.x
- XLSX 匯出、Chromium 平台的「綁定檔案自動回存」、拖曳排序、PR 標記、Wake Lock、補登、體態紀錄、深色模式
- 器材設定檔的 plates 模式（槓片配置提示）
- 專案檔以 `CompressionStream` 進行 gzip 壓縮，匯入時自動判斷
- Google 表單 → Apps Script → GitHub Issue 自動轉送（§9.3）

### 0.2.0 — 週期化
- 大週期、中週期、小週期（年→季→月→週）規劃與檢視
- 漸進規則自動化（每週 +X kg 或 +Y%、依 RPE 自動調整）
- 減量週（deload）範本
- App 鎖（PIN）評估
- 肌群訓練量熱圖

### 之後評估
- 從 Hevy、Strong 的 CSV 匯入
- 點對點傳輸（QR code 或 WebRTC，教練與學生面對面直接交換檔案，不經過雲端）
- 包裝成原生 App（Capacitor），以解決 iOS 檔案存取限制

---

## 14.1 路線圖

### v0.2.0（草案）
> 以下各項皆為草案規劃，**實作前需經書回確認詳細規格**。

- **M13 個人模式**：無教練自訓使用流程與首頁體驗優化（實作前需經書回確認詳細規格）。
- **M14 自動加重建議（雙重漸進，已實作）**：
  - **適用範圍**：僅對 `setType === "working"` 且計畫目標同時具備「次數範圍（`min`／`max`）」與明確「重量（`load`）」的組提供建議；熱身組、遞減組、力竭組，以及使用 `%1RM`、時間（`durationSec`）或距離（`distance`）的組一律不建議。若該學生無同動作上次已完成正式組紀錄，亦不建議。
  - **判斷規則**（重量保留原始 `{ value, unit }`，僅於計算時在記憶體中換算）：
    1. **連續兩次低於下限（`warn-below-min`，優先於規則 2）**：最近連續兩次該動作的已完成正式組中，皆有任一組實際次數 `< min` → 維持上次重量與次數、**不自動減重**，僅顯示 `⚠ 留意` 提醒徽章，由教練決定。
    2. **全面達上限（`increase-load`）**：上次所有正式組皆已完成（組數不少於計畫正式組數）、每組次數 `≥ max` 且每組重量 `≥ 計畫重量` → 依器材設定檔解析順序（`resolveProfileId`）自 `availableWeights` 取下一個嚴格大於上次最重正式組的重量，次數回到 `min`；若未設定器材或已達最大可用重量，改為 `increase-reps`（維持上次重量、次數封頂 `max`），並於原因說明提示。
    3. **部分未達上限（`increase-reps`）**：維持上次重量，每組建議次數為 `clamp(上次該組次數 + 1, min, max)`（若上次組數較少，缺組補 `min`）。
  - **開關與儲存**：設定頁「訓練 › 自動加重建議」為裝置本機 `kv` 開關（預設開啟），不寫入 `.coachchch` 專案檔、不提升 `schemaVersion`；建議值如 e1RM 一樣即時計算、不另存欄位。開始訓練時預填（保留 `target` 供比對、不修改原課表），重新打開進行中的訓練不會覆寫手動修改；可於徽章說明一鍵「改回上次的值」或「套用建議」（僅作用於未完成組）。
- **M15 堂數／套票管理**：學生剩餘堂數、扣堂與到期紀錄（實作前需經書回確認詳細規格）。
- **M16 學生月報 PDF/PNG**：彙整單月訓練出勤、總訓練量、肌群達成率與 PR 的可分享報表（實作前需經書回確認詳細規格）。
- **M17 0.2.0 整合**：將 M14／M15 的 schema 變更合併為單次版本提升，完成 migration 測試、雙語 i18n、四瀏覽器 E2E 與部署準備（實作前需經書回確認詳細規格）。
- **更多分化（已實作）**：已於課表精靈新增 12 份單日範本（`push-B`、`pull-B`、`legs-B`、`chest-back`、`shoulders-arms`、`chest`、`back`、`shoulders`、`arms`、`torso`、`limbs`、`lower-glute`）與 6 種分化（`cb_sa_l_3`、`torso_limbs_4`、`ul_glute_4`、`bro_5`、`ppl_ab_6`〔6 天推薦〕、`cb_sa_l_6`）；後續可視需求再評估 PHUL、全身×4。

### 候選清單（未排程）
- 今日一鍵開練
- 訓練日曆熱力圖
- 減量週提醒
- 休息計時通知
- 熱身組自動計算
- 課表模板庫
- 一頁上課模式
- 學生備註／傷病紀錄
- 學生端唯讀 HTML
- PR 牆
- 身體數據趨勢
- 進度照片
- 動作示範圖
- QR Code 交換
- 真機長期使用
- 資料救援演練
- 大量資料效能測試

### v0.3.0（評估中）
- **選用式雲端備份／同步**（Cloudflare R2 或其他物件儲存）。
- ⚠️ 此方向涉及重新檢討本規格「核心原則 1」（無後端），**需與書回詳細討論後才可實行**；未決定前維持現行核心原則 1 不變。
- 待決事項：
  1. **由誰提供**：官方託管、使用者自帶儲存空間（BYOS），或兩者並行。
  2. **裝置端加密**：上傳前一律端對端加密，雲端僅存密文。
  3. **預設關閉**：本地優先不變，未開啟時零網路連線。
  4. **同步衝突**：多裝置同時修改的合併與衝突解決流程。
  5. **認證**：無密碼／Passkey、一次性驗證碼或最小權限憑證。

---

## 15. 風險與待決事項

### 15.1 風險

| 風險 | 影響 | 對策 |
|---|---|---|
| 使用者不備份，裝置遺失或清除瀏覽器資料 | 資料全部消失 | 備份提醒（§6.4）、首次使用說明、破壞性操作前自動備份 |
| iOS 在 Safari 分頁中使用時，資料可能被清除 | 資料消失 | 強制引導加入主畫面、`storage.persist()`、設定頁顯示風險狀態 |
| 同一位教練在手機和平板上都修改資料 | 兩邊版本分歧 | 以合併匯入解決（id + updatedAt），在說明文件中建議「一台主力裝置」 |
| 學生交換檔與教練的版本衝突 | 資料被覆蓋 | 合併規則加上衝突摘要；被刪除的資料以墓碑保留 |
| 沒有後端，無法得知使用狀況 | 難以改善產品 | 依靠 Google 表單與 GitHub Issues；可以考慮放一個不含個資的匿名回饋按鈕 |
| 動作庫的翻譯品質 | 專業術語錯誤 | 建立術語表，英文版請熟悉健身英文的人確認 |
| 上線後更換網域 | 使用者的瀏覽器資料「消失」 | 正式公開前確定網域；預設的 `*.dev` 網址一律轉址（§11.3） |
| 引入 CC-BY-SA 的動作資料 | 授權義務擴散到動作庫 | 0.1.0 只用公有領域的 free-exercise-db 與 CC0 的社群貢獻（§5.2） |
| 有人 fork 後包裝成封閉的付費產品 | 搶走使用者、混淆品牌 | AGPL 要求修改版公開原始碼；商標政策禁止 fork 使用 coachchch 名稱與圖示（§16） |
| 外部貢獻沒有簽 CLA | 日後無法更改授權 | CLA Assistant 自動檢查，未簽署的 PR 不合併（§16.4） |
| Apps Script 的 GitHub token 外洩 | 有人能在 repo 亂開 Issue | 使用只有單一 repo Issues 權限的 fine-grained token，並設定到期日 |

### 15.2 已決定事項（r2）

| # | 事項 | 決定 |
|---|---|---|
| 1 | 名稱與網域 | **coachchch**（原暫名 CoachLog 與英國 COACHLOG LTD 的教練 App 同名，已改名）。網址 `coachchch.hui.art`（子網域用 CNAME 指向 Cloudflare） |
| 2 | 收費與授權 | 免費開源；程式碼 AGPL-3.0-or-later、動作資料 CC0、名稱與圖示以商標政策保護、外部貢獻需簽 CLA（§16） |
| 3 | 動作庫來源 | free-exercise-db（Unlicense）為基礎，加上教練與學生的回報 |
| 4 | 回報流程 | 第一階段：專案專用帳號的 Google 表單；第二階段：GitHub Issue Forms ＋ Google 表單自動轉 Issue → PR → CI 驗證（§9） |
| 5 | 框架與託管 | React + Vite + TypeScript；Cloudflare Workers 靜態資源（Pages 也可） |
| 6 | 重量單位 | 原生儲存 `{value, unit}`，搭配器材設定檔（§7.4） |

### 15.3 仍待決

1. GitHub repo 放在個人帳號，還是建立一個 organization（之後交接給其他維護者比較方便）。CLA 的授權對象要跟著決定（個人或組織）。
2. 0.1.0 的預設動作清單（150–250 個）由誰挑選：可以先由我從 free-exercise-db 篩選出草稿，再由你或熟識的教練確認。
3. 正式公開前，請熟悉開源授權的律師確認 §16 的授權、商標政策與 CLA。
4. 是否在台灣經濟部智慧財產局申請「coachchch」商標（第 9 類軟體、第 42 類線上服務）。

---

## 16. 授權、商標與貢獻

> 目標：任何人都可以使用（包括教練拿來帶付費學生）、fork、持續開發；但不能把它改成封閉的付費產品，也不能冒用 coachchch 的名稱。
> ⚠️ 以下為規劃，正式公開前請熟悉開源授權的律師確認。

### 16.1 授權總覽

| 對象 | 授權 | 檔案 |
|---|---|---|
| 程式碼（`src/`、`tools/`、建置設定） | **AGPL-3.0-or-later** | `LICENSE` |
| 動作資料（`data/exercises/`、`data/equipment-profiles.json`） | **CC0-1.0** | `data/LICENSE` |
| 文件（README、使用說明、本規格） | CC BY 4.0 | `docs/LICENSE` |
| 名稱「coachchch」、標誌、圖示 | **不在上述授權範圍**，依商標政策 | `TRADEMARK.md` |
| JSON Schema（`schema/*.json`） | CC0-1.0（讓其他工具也能自由讀寫 `.coachchch` 檔） | 檔案內 `$comment` 註明 |

**為什麼不選「禁止商用」的授權：** 教練用 coachchch 帶付費學生本身就是商業用途，非商用授權（如 PolyForm Noncommercial、CC BY-NC）會讓目標使用者違規；而且限制商用就不再是開源。

**為什麼選 AGPL：**
- 任何人都可以使用、修改、商用，教練沒有任何限制。
- 修改後提供給他人使用（包括放在網站上讓人透過網路使用），就必須公開修改後的完整原始碼。想把它改成封閉付費產品的人做不到。
- 經 OSI 認可，是真正的開源，社群接受度高。

**「or-later」：** 允許日後採用 FSF 發布的新版 AGPL，避免授權過時。

### 16.2 程式碼的具體做法

- 每個原始碼檔案開頭加 SPDX 標頭：
  ```ts
  // SPDX-License-Identifier: AGPL-3.0-or-later
  // Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
  ```
- `LICENSE` 放 AGPL-3.0 全文（從 gnu.org 下載原文，不可修改）。
- App 的「關於」頁與頁尾放「原始碼」連結，指向 GitHub repo。這是 AGPL 第 13 條要求的「向透過網路使用的人提供原始碼」的實作方式。fork 的版本必須把連結改成指向自己的原始碼。
- 相依套件授權需與 AGPL 相容。目前規劃的 React（MIT）、Dexie（Apache-2.0）、Zod（MIT）、SheetJS CE（Apache-2.0）、jsPDF（MIT）都相容。CI 加入授權檢查（例如 `license-checker`），禁止引入不相容或「非商用」授權的套件。
- 第三方授權聲明：建置時自動產生 `THIRD_PARTY_NOTICES.txt`，並在「關於」頁可以查看。

### 16.3 商標政策（`TRADEMARK.md` 摘要）

授權管的是程式碼，不管名字。商標政策用來保護品牌：

| 情境 | 是否允許 |
|---|---|
| 說明「本專案 fork 自 coachchch」「相容 `.coachchch` 檔案格式」 | ✅ 允許（事實陳述） |
| 未修改的官方版本，用 coachchch 名稱介紹、教學、寫文章 | ✅ 允許 |
| 未修改程式但自行架設公開網站，仍使用 coachchch 名稱 | ❌ 禁止，必須改名並換掉圖示 |
| fork 後繼續叫 coachchch，或用相似名稱（例如 coachchch-pro、coach-chch） | ❌ 禁止，fork 必須改名並換掉圖示 |
| 用 coachchch 的名稱或圖示販售產品或服務 | ❌ 禁止，除非取得書面同意 |
| 暗示與官方有合作或背書關係 | ❌ 禁止 |

- 補充：是否在台灣智慧財產局申請註冊商標，見 §15.3。即使沒有註冊，先在 repo 宣告政策並持續使用，也能累積主張的基礎。
- `.coachchch` 檔案格式本身開放：任何人都可以寫程式讀寫這個格式，這不受商標限制。

### 16.4 貢獻流程與 CLA

**為什麼需要 CLA：** 每段外部貢獻的著作權屬於貢獻者本人。沒有 CLA，日後若要調整授權（例如換成新的授權、或另外推出商業授權），就必須逐一取得所有貢獻者的同意。

**做法：**
- 採用**個人貢獻者授權協議（Individual CLA）**，以 Apache ICLA 為藍本改寫：貢獻者保留著作權，但授予專案維護者（你或之後的組織）永久、全球、免費、不可撤銷的授權，包含重新授權的權利，並附專利授權。
- 用 **CLA Assistant**（GitHub App）自動處理：第一次開 PR 的人會收到留言，點連結同意後，PR 的檢查才會通過。
- CLA 中由維護者承諾：**每個公開發布的版本都會以 OSI 認可的開源授權提供**。貢獻者因此不必擔心專案日後被整個封閉化；維護者仍可「另外」提供其他授權。
- 只有程式碼需要 CLA。動作建議（Issue 或 Google 表單）在表單上註明「以 CC0 釋出」即可，不需要簽 CLA。
- 翻譯貢獻（`locales/*.json`）同樣需要 CLA，因為它和程式碼一起發布。

**`CONTRIBUTING.md` 內容大綱：**
1. 歡迎的貢獻類型：動作建議、翻譯、錯誤回報、程式碼
2. 開發環境設定與指令（`npm install`、`npm run dev`、`npm test`）
3. 程式風格（ESLint + Prettier、TypeScript strict）
4. Commit 訊息格式（Conventional Commits）
5. CLA 說明與簽署方式
6. 動作資料的貢獻規則（一動作一檔、中英文名稱必填、CC0）
7. 行為準則（Contributor Covenant）

### 16.5 未來的彈性

因為所有貢獻都簽了 CLA，維護者保有以下選擇權（目前都不打算使用，只是保留）：
- 將授權改為其他開源授權。
- 對想要封閉使用的企業另外提供商業授權（雙重授權）。

---

## 17. 參考資料

- Hevy — https://www.hevyapp.com/
- Gymwork — https://www.gymwork.pro/
- Hevy Coach 價格 — https://www.getapp.com/all-software/a/hevy-coach/
- TrueCoach 價格 — https://www.g2.com/products/xplor-truecoach/pricing
- TrueCoach 評論摘要（教練端手機 App 的問題）— https://www.getapp.com/recreation-wellness-software/a/fitbot
- Logr（本地優先個人紀錄）— https://apps.apple.com/app/id6759968145
- GymMane（F-Droid，完全離線）— https://f-droid.org/packages/com.gymmane.app/
- PearLift（開源、本地優先）— https://github.com/Okazakee/PearLift
- MuscleBook.net（開源、IndexedDB）— https://github.com/cfilipov/MuscleBook.net
- 小熊教练 — https://apps.apple.com/cn/app/id1459951530
- MoHot 報導（數位時代）— https://www.bnext.com.tw/article/49843/meet-startup-interview-mohot
- Storage for the web（Safari 七天清除政策與主畫面 PWA 例外）— https://web.dev/articles/storage-for-the-web
- free-exercise-db（Unlicense）— https://github.com/yuhonas/free-exercise-db
- wger 授權說明 — https://github.com/wger-project/wger
- workout.cool — https://github.com/Snouzy/workout-cool
- payload-training-app — https://github.com/codee-sh/payload-training-app
- Agent Arnold（用 Claude Code 製作）— https://hnshowcase.com/post/47599944/agent-arnold-gym-tracker-100-vibe-coded-from-my-phone-betwee
- GitHub Issue Forms 語法（欄位 id 可用於網址預填）— https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/syntax-for-githubs-form-schema
- Cloudflare Pages 自訂網域（子網域用 CNAME）— https://developers.cloudflare.com/pages/platform/custom-domains/
- Cloudflare Pages 與 Workers 比較 — https://developers.cloudflare.com/workers/static-assets/compatibility-matrix
- GNU AGPL-3.0 原文 — https://www.gnu.org/licenses/agpl-3.0.html
- PolyForm Noncommercial 1.0.0 — https://polyformproject.org/licenses/noncommercial/1.0.0/
- Functional Source License — https://fsl.software/
- Creative Commons：不建議將 CC 授權用於軟體 — https://creativecommons.org/2011/04/15/using-cc0-for-public-domain-software/
- CLA Assistant — https://github.com/cla-assistant/cla-assistant
- Apache Individual CLA — https://www.apache.org/licenses/icla.pdf
- WebKit Storage Policy — https://webkit.org/?p=14403
- showSaveFilePicker 支援度 — https://caniuse.com/mdn-api_window_showsavefilepicker
