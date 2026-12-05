# coachchch 工作階段交接（2026-12-04）

> 給接手的 Claude Code（雲端版）。先讀 `CLAUDE.md` 與 `docs/spec.md`，再讀本檔。

## 1. 目前進度

| 里程碑 | 狀態 | Commit |
|---|---|---|
| M0 專案骨架 | 完成 | — |
| M1 domain 層 | 完成 | — |
| M2 storage 層 | 完成 | — |
| M3 動作庫 | 完成 | `74bfae8` |
| M4 學生管理＋課表編輯 | 完成 | `72afcc4` |
| M5 訓練紀錄 | 完成 | `4b02437` |
| M6 進度與統計、e1RM 趨勢、1RM 計算器 | 完成 | `0e5856f`、`fe8073c`（測試修正） |
| **M7 匯出** | 完成，已 push，CI（check + e2e）全綠 | `ac102e1` |
| **M8 回報機制（§9）、設定頁（§5.6）、iOS 加入主畫面引導（§6.3）** | 完成，已合併至 `main`（PR #1） | `5a97552` |
| **M9 英文翻譯、無障礙／效能（§12）、部署準備** | 完成，已合併至 `main`（PR #2）；正式部署待書回手動操作 `docs/deploy.md` | `ad2ac2c` |
| **M10 課表精靈（§5.3 PG-11）** | 完成，已合併至 `main`（PR #3） | `bcae99f` |
| **M11 介面精簡化（§5.3、§5.4、§7.5、§13）** | 完成，已合併至 `main`（PR #4） | `ab37147` |
| **M12 分析頁＋六組主題色＋部署修正與路線圖** | **完成（PR 待審查，分支 `feat/m12-analysis-themes`）** | — |

## 2. M12 做了什麼（供參考）

- **分析頁：每週肌群組數（`/trainees/:id/analysis`、Schema v2 → v3）**
  - 新增純邏輯 [`src/domain/muscle-volume.ts`](file:///home/antigravity/AsaEwing/coachchch/src/domain/muscle-volume.ts)（100% 單元測試）：日曆週（本地週一～週日，支援本週／上週）、17 個動作庫肌群對應 15 個群組（主要 +1、次要 +0.5、同組同群組取最大值，排除熱身組、含時間與距離類，未對應自訂動作統計為 `unmappedSets`）、未練／不足／達標／偏多狀態與排序。
  - Schema 升版至 `schemaVersion: 3`（產生 `public/schema/coachchch.v3.schema.json`，保留 v1／v2），於 `Settings` 與 `Trainee` 同步加入可選欄位 `weeklyMuscleTargets`（優先序：學生專用 > 全體預設 > 內建 10/6/4），補齊 `2 -> 3` migration 與學生交換檔測試。
  - 實作 `AnalysisPage`、`TargetEditorDialog`（套用到「這位學生／所有學生（預設）」與「這位學生改回使用預設」）、`BodyDiagram`（正／背面鏡像 SVG）。
- **六組主題色（`keep` 變體，12 組全數達 WCAG AA）**
  - 新增 `src/domain/theme-palettes.ts` 與 108 組對比度自動化測試；保留青瓷暗色卡片面 `#3a4e5a`（搭配 `accent`/`ok` `#98c9bc`、`over` `#c2b5da`、`warn` `#dcba78`、`muted` 76%），其餘 5 組暗 64%／亮 70%（`over` `#b1a2cc`、`ok` `#7fb3a6`、亮 `warn` `#8c5f18`）。
  - `src/index.css` 以靜態 hex fallback ＋ `@supports (color: color-mix(...))` 覆寫實作 12 組主題變數，設定頁新增 6 色塊選擇器（存於 `localStorage` `coachchch.palette`），PWA manifest `theme_color` 設為青瓷暗色 `#26343c`。
- **部署與路線圖文件**
  - `wrangler.jsonc` 加入 `"workers_dev": false` 與 `"previews": {}`；修正 `docs/deploy.md` 與 `docs/spec.md` §11.3 Workers 自訂網域需託管 DNS Zone 於 Cloudflare 之說明。
  - 更新 `CLAUDE.md`／`GEMINI.md` 里程碑與 `docs/spec.md` §14.1 路線圖（v0.2.0 M13–M17 草案、17 項候選清單、v0.3.0 評估中雲端備份）。

## 3. M11 做了什麼（供參考）

- **Schema v2 與升級（`src/domain/schema/`、`src/domain/migrations/`）**
  - 升版 `CURRENT_SCHEMA_VERSION = 2`（產生 `public/schema/coachchch.v2.schema.json`，並保留 `v1` schema 檔）。
  - `Performance` 新增可選欄位 `rir`（訓練紀錄可直接保存 RIR，不需強制換算成 RPE）；`Session` 與 `SessionEntry` 新增可選欄位 `restSecOverride`（支援訓練中暫時調整單一動作或今天所有動作的休息時間，不修改課表）。
  - 新增 `1 -> 2` migration 與單元測試，舊版 v1 `.coachchch` 檔案可無痛匯入升級。
- **訓練紀錄頁精簡化（`src/features/sessions/`、`src/domain/volume.ts`）**
  - 訓練頁隱藏全域主選單與備份橫幅；頂部精簡標題列顯示返回、訓練名、學員名・已進行時間・即時總訓練量（kg/lb，不存檔），體重／震動／聲音收進右側「⋯」設定對話框。
  - 動作卡片改為單行緊湊表格（`40px | 1fr | 1fr | 56px | 44px`，熱身組黃色「熱」＋「—」、動態 RPE/RIR 欄含可點擊 `ⓘ` 說明、完成一組自動帶入下一組空白重量、已完成列降透明度），微調列僅於目前聚焦列下方出現。
  - 底部固定休息倒數條可點擊展開調整面板（60/90/120/180 秒、−15/+15 秒、只改這個動作／今天所有動作），明確提示不改動原課表。
  - 自體重係數（§7.5）：為 `data/exercises/*.json` 中 33 個自體重／加掛／輔助動作標註 `bodyweightFactor`（依 Ebben et al. 2011 與人體分節重量推估）；未填體重時徒手動作不計入總訓練量並顯示提示。
- **課表編輯頁精簡化（`src/features/programs/`）**
  - 強度方式（RIR／RPE／不設定）、重量方式（kg／lb／%1RM／不指定）、休息秒數拉到動作層級，下方顯示「器材：… · 以上設定套用到所有組」與可展開的「RIR / RPE 是什麼？（含新手建議）」。
  - 每組縮為單行（`36px | 1fr | 1fr | 56px | 36px`），熱身／遞減／力竭以「熱」「N↓」「N!」呈現，點組號展開個別設定（類型、個別休息「沿用 N」、備註）；卡片底部按鈕改為「＋ 新增一組（複製上一組）」，徹底消除 360px 破版。
  - 訓練日頁籤右側新增「統一休息」面板（60/90/120/180 秒、這一天／整份課表、預設勾選「孤立動作另外用 60 秒」）。
- **觸控目標例外與測試**
  - 針對高密度輸入列於 `CLAUDE.md`、`GEMINI.md` 與 `tests/e2e/a11y.spec.ts` 明確紀錄並驗證最小尺寸例外（訓練頁 `✓` `≥ 44×40`、微調按鈕 `≥ 50×36`、課表組號／`×` `≥ 36×40`、`ⓘ` 說明按鈕 `≥ 44×36`），其餘主要按鈕一律維持 `≥ 44×44`。
  - 新增 `volume.test.ts`、擴充 `e1rm.test.ts`／`session-ops.test.ts`／`program-ops.test.ts`（`domain/` 與 `storage/` 維持 100% 覆蓋率），並新增 `tests/e2e/m11-compact-ui.spec.ts` 與 `docs/screenshots/m11/` 改版前後對照截圖。

## 3. M10 做了什麼（供參考）

- **規格與審核文件**
  - `docs/spec.md` §5.3 新增 `PG-11 課表精靈（P0）`、§14 `0.1.0` 新增「課表精靈（PG-11）」，同步更新 `CLAUDE.md` 與 `GEMINI.md` 里程碑。
  - 新增 `docs/templates-review.md`：以手機友善表格列出 10 份分化範本草稿的中文動作名、處方與 `gym`／`dumbbell`／`bodyweight` 候選清單，供書回快速審核。
- **分化範本與純邏輯層（`data/templates/*.json`、`src/domain/program-wizard/`）**
  - 新增 10 份 CC0 分化範本草稿（`full-body-A/B/C`、`upper-A/B`、`lower-A/B`、`push`、`pull`、`legs`，皆標記 `"status": "draft"`），並以 Vitest CI 測試驗證 Zod schema、候選 ID 全數存在於 `data/exercises/`、三器材每欄 ≥ 1 候選、主項複合開頭、腿日必含蹲＋髖鉸鏈與推拉平衡。
  - `src/domain/program-wizard/`（100% 單元測試覆蓋率）：實作 2–6 天 × 3 種經驗的推薦＋替代分化規則（`recommendSplits`）、目標處方與熱身組／時間類動作處理（`prescribeSlot`、`materializeSets`），以及相容既有 v1 schema 的草稿產生器（`buildWizardPreview`、`buildProgramFromWizard`）。
- **精靈 UI 與無障礙／離線（`src/features/programs/wizard/`）**
  - `NewProgramDialog.tsx` 新增「用精靈建立」與「從空白開始」入口選擇；`ProgramWizardPage.tsx` 由 `src/App.tsx` lazy 載入（`/trainees/:id/programs/wizard` 與 `/templates/wizard`），教練與無教練模式皆可用。
  - 一頁一題（Q1 目標、Q2 天數、Q3 經驗、Q4 器材、Q5 選填時間預設 60 分鐘）支援上一步，分化二選一後進入預覽頁（可調名稱、週數預設 8 週、候選替換、力量＋中階以上可勾選 80% 1RM 預設關閉、附免責聲明），建立後直接進入 `ProgramEditor`。
  - 新增 `wizard.test.tsx`、`tests/e2e/program-wizard.spec.ts`（含 WebKit 與 `mobile-webkit-360`），並納入 `a11y.spec.ts` 深淺色 axe 掃描與 `offline-csp.spec.ts` 離線 lazy 路由驗證。

## 3. M9 做了什麼（供參考）

- **英文翻譯與 i18n（§10）**
  - 新增 `docs/glossary.md` 中英術語表，並逐行校對 `src/i18n/locales/en.json` 統一術語與自然表達。
  - 補強 `src/i18n/dictionary.test.ts`（檢查 key 一致且兩語系皆無空字串／純空白）與 `src/domain/library.test.ts`（單語自訂動作跨語系 fallback）。
  - 新增 `src/i18n/format.ts`（快取的 `Intl.DateTimeFormat` 與 `Intl.NumberFormat`，一般日期使用 `dateStyle: 'medium'`、緊湊空間使用 `{ month: 'numeric', day: 'numeric' }`，檔名／CSV／AI Markdown 維持 ISO `YYYY-MM-DD`），全面套用至學生、訓練紀錄、進度、趨勢、1RM 計算器與設定頁。
- **無障礙（§12）**
  - 加入 `@axe-core/playwright`（`devDependency`，MPL-2.0，通過 `npm run licenses`）。
  - 新增 `tests/e2e/a11y.spec.ts`：深淺色主題 7 大核心頁（首頁、學生、課表、訓練紀錄、進度、設定、動作庫）axe 零 serious/critical、360px 零水平捲動與主要按鈕 ≥ 44×44、桌機純鍵盤操作「新增學生 → 記錄一組」。
  - 修正 axe 抓出的實戰問題：淺色主題主按鈕／徽章／已完成組對比度達 WCAG AA、`ProgramEditor` 的 `role="tablist"` 移除非 tab 按鈕、`MuscleWeekTable` 橫向捲動容器加 `tabIndex={0}`、`App` 補 `<main>` landmark 與焦點外框。
- **效能、離線與 10 萬組壓測（§12）**
  - 次要路由以 `React.lazy` + `<Suspense>` 拆分、匯出模組改動態 `import()`，保留首頁與 `SessionPage` 於主 chunk 確保記錄低延遲；vendor 拆 chunk 後主 `index-*.js` 從 711.53 kB 降至 95.93 kB（gzip 28.55 kB），48 個檔案全由 Workbox precache。
  - `SessionHistory` 加分頁（「顯示更多」，≥ 44×44、走 i18n）與 `Map` 查找；`ProgressPage` 與 `ExerciseTrend` 補 `useMemo`。
  - 新增獨立指令 `npm run bench`（`tools/bench.mjs`）跑 30 位虛構學員 × 2 年（100,320 組）壓測，並將 `.coachchch` 匯出改為不縮排 JSON（28.30 MB < §12 30 MB 目標，仍相容匯入舊版 2 空白縮排檔案）；以 `npx lighthouse` 取得 mobile 分數（Performance 87、Accessibility 100、Best Practices 100）。
  - 新增 `tests/e2e/offline-csp.spec.ts`：離線 E2E 驗證包含「首次載入後從未點開過的 lazy 路由（設定、動作庫、列印頁）」皆可離線運作。
- **部署準備與商標／自架規範（§11.3、§12、§16.3）**
  - 新增 `public/_headers`（嚴格 CSP `script-src 'self'`、`style-src 'self' 'unsafe-inline'`、`frame-ancestors 'none'` 與 `X-Content-Type-Options`、`Referrer-Policy`、`Permissions-Policy`）；於 `src/zod-csp.ts` 啟用 `z.config({ jitless: true })` 並由 `src/main.tsx` 與 `src/test-setup.ts` 優先載入，讓 Zod v4 在嚴格 CSP 下零 `eval` 違規同時保持 `src/domain/` 無全域副作用（四套瀏覽器 E2E 實測通過）。
  - 更新 `wrangler.jsonc`（`compatibility_date: 2026-12-04`），新增 `docs/deploy.md`、`TRADEMARK.md` 與 `README.md`「官方網站與自行架設」章節，同步更新 `docs/spec.md` §6.2、§12、§14、§16.3。

## 3. M8 做了什麼（供參考）

- **設定頁（`src/features/settings/`，§5.6 SE-1～SE-6）**
  - `SettingsPage.tsx`：模式切換（教練／無教練）、教練名稱、介面語言（繁中／英文，透過 `SettingsI18nProvider` 即時同步全站與 `<html lang>`）、顯示單位（`kg` / `lb`）、%1RM 取整、外觀主題（跟隨系統／淺色／深色，存於本機 `localStorage` 不動 `.coachchch` v1 schema）、1RM 公式與 RPE 修正、預設休息秒數與倒數提示（震動／聲音）、裝置狀態與關於區塊。
  - `EquipmentProfilesSection.tsx`：檢視內建器材設定檔並新增／編輯／刪除自訂 `step`／`list`／`plates` 設定檔。
  - `BackupSection.tsx` 與 `src/features/app/BackupBanner.tsx`：備份提醒天數（1–30 天或關閉 `null`）、首頁首次／逾期備份提醒橫幅（§6.4）、完整專案檔匯出（可選加密）與匯入（取代前自動備份或合併，§6.5–§6.6）。
  - `Repository.updateSettings`：單一 Dexie transaction 內原子合併設定，避免連續切換覆寫。
- **裝置狀態與 iOS 加入主畫面引導（`src/pwa/`，§6.3）**
  - `platform.ts`、`theme.ts`、`PwaProvider.tsx`、`IosInstallGuide.tsx`：standalone 與 `navigator.storage.persist()` 狀態顯示；iOS Safari 分頁首次開啟顯示含分享／加入主畫面圖示的引導橫幅，關閉後記於 `localStorage` 不再出現，設定頁可隨時重新開啟說明對話框。
- **回報機制與動作庫（§9）**
  - `config/feedback.json` 與 `src/domain/feedback.ts`（Zod 驗證＋嚴格白名單 URL 組裝，確保絕不含學生或訓練數據；`baseUrl` 為空時停用按鈕並顯示「尚未開放」）。
  - `src/features/feedback/FeedbackLink.tsx`（一律 `target="_blank" rel="noopener noreferrer"`）、`src/features/exercises/ExercisesPage.tsx`（`/exercises` 獨立動作庫頁）與 `ExercisePicker.tsx`（自訂動作旁「回報」＋底部「建議新增動作」與 CC0 聲明）。
- **測試**：新增 `feedback.test.ts`、`platform.test.ts`、`theme.test.ts`、`settings.test.tsx`、`exercises.test.tsx`、`tests/e2e/settings.spec.ts`（含 WebKit 與 360px 檢驗）。

## 4. M7 做了什麼（供參考）

- `src/export/`（純邏輯，完整單元測試）
  - `schedule.ts`：`buildSchedule(program, scope, ctx)`，PDF 與 PNG 共用的版面模型。同次數的組合併成「3 × 5」，%1RM 顯示「75%（≈ 75 kg）」。
  - `canvas-schedule.ts`：Canvas 2D 繪製 1080 px 寬的 PNG。
  - `csv.ts`：照規格 §8.2(c) 的欄位，開頭加 UTF-8 BOM、CRLF 換行，有公式注入防護，排除已刪除與 `planned` 的訓練。
  - `markdown-ai.ts`、`prompt.ts`：AI 用 Markdown 與提示詞。
  - `filename.ts`：產生匯出檔名。
- `src/domain/filename.ts`：`safeSegment`，從 `storage/project-io.ts` 搬出來。
- `src/features/export/`
  - `PrintSchedule.tsx` 與 `print.css`：列印頁走瀏覽器的列印並存成 PDF。所有規則限定在 `body:has(.print-sheet)` 底下，列印時以 `display:none` 移除 App 外殼。
  - `ProgramExportDialog.tsx`：選擇列印或匯出 PNG 的範圍。
  - `TraineeExport.tsx`：CSV、AI Markdown、複製 AI 提示詞，以及學生交換檔（可選擇密碼加密，密碼至少 8 字，需輸入兩次）。
  - `useScheduleContext.ts`：匯出需要的資料。
  - `scope.ts`：匯出範圍的處理。
- 路由 `/programs/:id/print/:kind/:target?`；列印頁不顯示教練側欄。
- E2E `tests/e2e/export.spec.ts`：含「20 位學生、印 1 天課表的 PDF 只有 1 頁」的回歸測試（僅 Chromium 執行）。
- 未做：XLSX（P1）、PDF 手寫欄位。

## 5. 協作規則（書回訂的，務必遵守）

- 每次回覆都要加上稱呼（書回／呆／呆拿），只用繁體中文（台灣）；程式碼、註解、commit message 用英文。
- 每個里程碑先用 Plan 模式提出計畫，書回確認後才實作；規格不清楚就停下來問。
- `npm test`、`npm run lint`、`npm run typecheck`、`npm run build`、`npm run licenses`、E2E 全部通過才**提出** commit，等書回確認後才 commit；push 也要先問。部署更要先問。
- Conventional Commits，結尾加 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`。
- 核心原則：
  - 不得有後端、分析工具或第三方 Cookie。
  - 重量一律存成 `{value, unit}`，絕不改寫。
  - e1RM 不存檔。
  - 破壞性操作前先下載備份。
  - 所有介面字串走 i18n，zh-TW 與 en 的 key 要一致。
  - 每個原始碼檔案都要有 SPDX 標頭。
  - 測試資料只用虛構人物。
  - 相依套件必須與 AGPL 相容。
- 專案檔目前為 `schemaVersion: 2`（M11 經書回確認升版以支援 `Performance.rir` 與 `restSecOverride`），附 `1 -> 2` migration 與測試。
- 部署平台是 Cloudflare **Workers Static Assets**（不是 Pages）；可以部署時要主動告知書回，未經同意不可部署。
- **agy／Gemini 分工：**
  - 本機的 `CLAUDE.md` 規定：探索、實作、測試由 Gemini（`agy`）執行，Claude 負責派工、驗收（`git status`、`git diff --stat` 與關鍵 diff）、回報與 commit。
  - 本機呼叫路徑是 `"$LOCALAPPDATA/agy/bin/agy.exe"`。
  - 書回的帳號不支援 `--mode auto`，agy 會自動退回預設模式，結果不受影響。
  - **雲端環境很可能沒有 agy**：接手時先向書回確認雲端版的分工方式，再開始動工。

## 6. 開發上踩過的坑

- **Playwright 的 port 4173：** webServer 在本機會重用 port 4173，殘留的 preview server 會讓 E2E 誤判失敗；先清掉佔用的程序再跑。
- **Firefox 的 E2E：** 本機無法啟動，只在 CI 上跑。
- **`useLiveQuery` 的舊結果：** 新查詢完成前會保留上一次的結果，切換對象時要檢查資料屬於哪一筆，參考 `useScheduleContext` 比對 `traineeId` 的做法。
- **非同步資料的測試：** 元件測試要用 `findBy` 或 `waitFor`。整套測試一起跑時負載較高，按鈕「之後才會啟用」之類的斷言一定要用等待的寫法。
- **特殊字元與 BOM：** 用 shell heredoc 或 Python 寫檔時，反斜線和非 ASCII 字元可能被改壞。BOM 一律寫成 `String.fromCharCode(0xfeff)`，不要在原始碼中放字面上的 BOM 字元。
- **React Compiler：** lint 規則有啟用，但編譯器本身沒有開。
- **Zod v4 與嚴格 CSP：** Zod v4 預設嘗試 `new Function()` JIT 編譯，會在 `script-src 'self'` 下觸發 `eval` 違規；已在 `src/zod-csp.ts` 執行 `z.config({ jitless: true })`，於 `src/main.tsx` 與 `src/test-setup.ts` 第一個 import 載入，並在 `vite.config.ts` 將 `src/zod-csp.ts` 與 `zod` 同置於 `vendor-data` chunk（確保在 `repo-*.js` 等共享 chunk 執行模組頂層 `.parse()` 前生效，同時維持 `src/domain/` 純粹無副作用）。

## 7. 下一步：0.1.0 正式部署（書回手動操作）

1. M11 PR 審查合併進 `main`。
2. 依 `docs/deploy.md` 於 Cloudflare 後台連結 GitHub、設定 `coachchch.hui.art` 自訂網域並停用／轉址 `*.workers.dev`。
3. （選填）建立專案專用 Google 表單後填入 `config/feedback.json`。
4. 規劃 0.1.x／0.2.0 後續功能（如 0.1.x 專案檔以 `CompressionStream` 進行 gzip 壓縮、匯入時自動判斷）。
