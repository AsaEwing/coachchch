# CLAUDE.md — coachchch

> coachchch — coach, with an echo. 給私人教練用的本地優先訓練紀錄 PWA。
> 完整規格：`docs/spec.md`（動工前與每個里程碑開始前都要先讀相關章節）。

## 回應語言與稱呼（最高優先規則）
- **每次回覆必加稱呼：** 每次回覆我時，必須明確加上我的稱呼，方便辨識是否因長對話或 tokens 壓縮導致記憶混淆或混亂。
  - 我的名字為 **書回**，社群常用暱稱為 **呆**、**呆拿** 等；可直接呼叫名字、名字搭配暱稱，或由 AI 自行取親切暱稱使用。
- **僅能使用繁體中文（台灣）進行回覆：** 與書回溝通一律只使用繁體中文（台灣）。
- 程式碼、註解、commit message、識別字使用英文。

## AI 協作與省額度分工規則

本專案以 **Gemini（透過 `agy`）為主力執行者**，**Claude（Claude Code）為派工、檢查與總結者**，以大幅節省 Claude 的 Token 額度：

### 角色分工
- **Claude 負責（派工／檢查／總結）：**
  1. 依 `docs/spec.md` 與里程碑拆解需求、擬定計畫與驗收條件，透過 Bash 呼叫 `agy -p` 分派給 Gemini 執行。
  2. 驗收 Gemini 的產出：用精簡指令（如 `git status`、`git diff --stat`、關鍵 diff 片段）搭配 Gemini 回報的驗證結果檢查是否符合核心原則、SPDX 標頭、i18n 與規格。
  3. 整理精簡進度與決策選項向書回回報；需修正時再次派工給 `agy`，確認通過後再執行 commit。
  4. **禁止事項：** 禁止直接使用 Read／Grep 大量讀檔、全專案掃描、大範圍自行寫碼，或開啟會大量讀檔的 Ultracode 子代理人；僅允許極少量已知位置的精準檢查。
- **Gemini（`agy`）負責（探索／實作／驗證）：**
  - 全專案探索、大型檔案／Log 分析、功能實作、修改檔案、補寫測試與執行 `npm test`、`npm run lint`、`npm run build`。

### 派工指令範本
1. **唯讀分析／架構探索／Log 排查**：
   `agy --mode plan -p "請分析 src/ 目錄的架構與資料流，列出關鍵檔案路徑與功能摘要（僅唯讀分析，不要改檔）"`
2. **開發實作／修 Bug／補測試／跑驗證**：
   `agy --mode auto -p "請依 docs/spec.md 完成 <任務描述與驗收條件>，修改相關檔案並執行 npm test、npm run lint、npm run build，最後精簡回報變更檔案清單、實作摘要與驗證結果。不要自行 git commit、git push 或部署。"`
3. **安全邊界**：派工給 `agy` 時一律明確要求「不要自行 `git commit`、`git push` 或部署」，由 Claude 驗收並經書回確認後再處理。
4. **路徑備援（Windows / Git Bash）**：若目前 Bash session 尚未載入新版 `PATH` 而找不到 `agy`，改用 `"$LOCALAPPDATA/agy/bin/agy.exe"`（或 `"$HOME/AppData/Local/agy/bin/agy.exe"`）呼叫。
5. **規則優先順序**：若與 Ultracode 等外掛的大範圍子代理人策略衝突，一律以本分工規則為準。

### `agy` 常用派工參數速查
- `--mode plan`：唯讀分析／架構探索（不改檔）
- `--mode auto`：實作、改檔並自動執行測試／lint／build
- `--effort low|medium|high`：依任務複雜度調整思考深度（簡單查詢用 `low`，里程碑開發用 `high`）
- `-c`（`--continue`）：延續上一輪 `agy` 對話做修正或補做，避免 Gemini 重讀整個專案
- `--print-timeout 300s`：可選，避免超長任務卡住（預設不限時）

## 核心原則（不可違反）
1. **沒有後端。** 不呼叫任何自架 API、不加任何分析／追蹤／第三方 Cookie。唯一允許的外部連結是 Google 表單與 GitHub Issue（新分頁開啟）。
2. **資料只在使用者裝置上：** IndexedDB（Dexie）為工作副本，`.coachchch` 專案檔（JSON）用於備份與搬移（規格 §6）。
3. **重量一律是 `{ value, unit }`**（unit 為 `"kg" | "lb"`），保存使用者輸入的原始值，絕不改寫；只在計算時於記憶體中換算（規格 §7.4）。
4. **e1RM 不存檔，**每次由實際紀錄計算（規格 §7）。
5. 任何破壞性操作（取代匯入、刪除學生、清除資料）前，先自動下載一份備份。
6. 介面字串不可寫死，一律走 i18n（`src/i18n/locales/zh-TW.json` 為主，`en.json` 為輔）。

## 技術棧
- TypeScript（strict）＋ React ＋ Vite（SPA，無 SSR）
- Dexie.js（IndexedDB）、vite-plugin-pwa（Workbox）、Zod（驗證，並產生 JSON Schema）
- Tailwind CSS、Radix（無樣式元件）
- 圖表：uPlot 或 Chart.js
- 測試：Vitest（單元）、Playwright（E2E，必須含 WebKit）
- 部署：Cloudflare Workers Static Assets（`wrangler.jsonc`，SPA fallback），網址 `https://coachchch.hui.art`

## 目錄慣例
```
src/
  domain/      # 純邏輯：型別、1RM、%換算、器材可用重量、合併、migration（必須 100% 單元測試，不可依賴 React 或 Dexie）
  storage/     # Dexie 資料表、匯入匯出、加密（Web Crypto）
  features/    # trainees / programs / logging / progress / exercises / settings
  export/      # pdf / image / xlsx / csv / markdown-ai
  i18n/
  pwa/
data/exercises/<id>.json      # 一個動作一個檔（CC0）
public/schema/coachchch.v1.schema.json
```

## 常用指令
```
npm install
npm run dev
npm test          # Vitest
npm run e2e       # Playwright
npm run lint      # ESLint + Prettier
npm run build
```
（若指令尚未存在，建立專案時依此命名。）

## 程式規範
- 每個原始碼檔案開頭加 SPDX 標頭：
  ```ts
  // SPDX-License-Identifier: AGPL-3.0-or-later
  // Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
  ```
- 新增相依套件前確認授權與 AGPL-3.0 相容；**禁止**「非商用」類授權。新增後更新 `THIRD_PARTY_NOTICES` 流程。
- 所有實體使用 UUID v7 作為 `id`，並有 `createdAt`、`updatedAt`，刪除用 `deletedAt` 墓碑（規格 §6.5）。
- 專案檔結構以規格 §13 為準；修改結構必須提升 `schemaVersion` 並寫 migration 與測試。
- Commit 使用 Conventional Commits（`feat:`、`fix:`、`docs:`、`data:`、`i18n:`、`chore:`、`test:`）。
- 測試資料一律使用虛構人物，不可出現真實學員資料。
- 觸控目標至少 44×44 pt；最小寬度 360 px 也要可用。例外（M11 精簡版面，經書回確認）：訓練紀錄頁每行組別高度 40 px（`✓` 按鈕寬度維持 44 px）、微調列按鈕高度 36 px（寬度至少 50 px）、課表編輯頁組號與 `×` 欄寬 36 px（高度維持 40 px）。

## 工作方式
- 每個里程碑先用 Plan 模式提出計畫，經我確認後才實作。
- 完成一個里程碑：跑 `npm test`、`npm run lint`、`npm run build` 全部通過，再提出 commit。
- 不要自行 push 或部署；需要時先問我。
- 規格不清楚或需要取捨時，停下來問我，不要自行假設。

## 里程碑（0.1.0）
- [x] M0 專案骨架：Vite+React+TS、ESLint/Prettier、Vitest、Playwright、Tailwind、PWA、i18n、wrangler.jsonc、SPDX 標頭、CI（GitHub Actions：lint/test/build/license check）
- [x] M1 domain 層：型別與 Zod schema（§13）、1RM（§7）、器材設定檔與可用重量（§7.4）、合併規則（§6.5）＋完整單元測試
- [x] M2 storage 層：Dexie 資料表、專案檔匯出匯入、學生交換檔、加密（§6.6）、備份提醒（§6.4）
- [x] M3 動作庫：free-exercise-db 轉換腳本（`tools/import-free-exercise-db/`）、挑選預設清單、繁中名稱、CI 驗證
- [x] M4 學生管理＋課表編輯（§5.1、§5.3）
- [x] M5 訓練紀錄（§5.4）：休息倒數、上次表現、超級組
- [x] M6 進度與統計（§5.5）、e1RM 趨勢圖
- [x] M7 匯出：PDF、PNG、CSV、AI Markdown（§8）
- [x] M8 回報機制（§9）、設定頁（§5.6）、iOS 加入主畫面引導（§6.3）
- [x] M9 英文翻譯、無障礙與效能檢查（§12）、部署到 coachchch.hui.art
- [x] M10 課表精靈（§5.3 PG-11）：問答式產生分化課表草稿
- [x] M11 介面精簡化：訓練紀錄頁與課表編輯頁緊湊單行版面、總訓練量與徒手體重係數、統一休息／訓練中調整休息（schema v2）
- [x] M12 分析頁（每週 15 肌群圓環、目標調整、人體位置圖，schema v3）＋六組主題色（含 12 組 WCAG AA 驗證）＋部署設定與路線圖文件

## 里程碑（0.2.0，規劃中，細節待討論）
- [x] M13 個人模式
- [x] M14 自動加重建議（雙重漸進，§5.3 PG-10）
- [ ] M15 堂數／套票管理
- [ ] M16 學生月報 PDF/PNG
- [ ] M17 0.2.0 整合（M14/M15 的 schema 變更合併為單次提升、migration 測試、i18n、E2E、部署）
