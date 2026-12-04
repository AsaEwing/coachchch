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
| **M8 回報機制（§9）、設定頁（§5.6）、iOS 加入主畫面引導（§6.3）** | **完成（PR 待審查，分支 `feat/m8-settings-feedback`）** | — |
| M9 英文翻譯、無障礙／效能（§12）、部署 | **下一步，尚未開始規劃** | — |

工作區尚有未 commit 的檔案：`CLAUDE.md`（書回自行修改的協作分工）、`GEMINI.md`（新檔）。這兩個是書回的，未經同意不要一起 commit。

## 2. M8 做了什麼（供參考）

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

## 3. M7 做了什麼（供參考）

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

## 4. 協作規則（書回訂的，務必遵守）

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
- 0.1.0 發布前 schema 維持 v1，不升版。
- 部署平台是 Cloudflare **Workers Static Assets**（不是 Pages），預定在 M9；可以部署時要主動告知書回，未經同意不可部署。
- **agy／Gemini 分工：**
  - 本機的 `CLAUDE.md` 規定：探索、實作、測試由 Gemini（`agy`）執行，Claude 負責派工、驗收（`git status`、`git diff --stat` 與關鍵 diff）、回報與 commit。
  - 本機呼叫路徑是 `"$LOCALAPPDATA/agy/bin/agy.exe"`。
  - 書回的帳號不支援 `--mode auto`，agy 會自動退回預設模式，結果不受影響。
  - **雲端環境很可能沒有 agy**：接手時先向書回確認雲端版的分工方式，再開始動工。

## 5. 開發上踩過的坑

- **Playwright 的 port 4173：** webServer 在本機會重用 port 4173，殘留的 preview server 會讓 E2E 誤判失敗；先清掉佔用的程序再跑。
- **Firefox 的 E2E：** 本機無法啟動，只在 CI 上跑。
- **`useLiveQuery` 的舊結果：** 新查詢完成前會保留上一次的結果，切換對象時要檢查資料屬於哪一筆，參考 `useScheduleContext` 比對 `traineeId` 的做法。
- **非同步資料的測試：** 元件測試要用 `findBy` 或 `waitFor`。整套測試一起跑時負載較高，按鈕「之後才會啟用」之類的斷言一定要用等待的寫法。
- **特殊字元與 BOM：** 用 shell heredoc 或 Python 寫檔時，反斜線和非 ASCII 字元可能被改壞。BOM 一律寫成 `String.fromCharCode(0xfeff)`，不要在原始碼中放字面上的 BOM 字元。
- **React Compiler：** lint 規則有啟用，但編譯器本身沒有開。

## 6. 下一步：M9

1. 審校 `src/i18n/locales/en.json` 英文翻譯品質與術語一致性（§10）。
2. 無障礙（WCAG AA 對比度、鍵盤操作）與效能檢查（§12）。
3. 確認 `config/feedback.json` 填入正式 Google 表單網址（或維持留空待後續填寫）。
4. 確認 Cloudflare Workers Static Assets 設定與網域 `coachchch.hui.art` 部署準備（部署前須經書回同意）。
