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
| **M7 匯出** | **完成，已 push，CI（check + e2e）全綠** | `ac102e1` |
| M8 回報機制（§9）、設定頁（§5.6）、iOS 加入主畫面引導（§6.3） | **下一步，尚未開始規劃** | — |
| M9 英文翻譯、無障礙／效能（§12）、部署 | 未開始 | — |

工作區尚有未 commit 的檔案：`CLAUDE.md`（書回自行修改的協作分工）、`GEMINI.md`（新檔）。這兩個是書回的，未經同意不要一起 commit。

## 2. M7 做了什麼（供參考）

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

## 3. 協作規則（書回訂的，務必遵守）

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

## 4. 開發上踩過的坑

- **Playwright 的 port 4173：** webServer 在本機會重用 port 4173，殘留的 preview server 會讓 E2E 誤判失敗；先清掉佔用的程序再跑。
- **Firefox 的 E2E：** 本機無法啟動，只在 CI 上跑。
- **`useLiveQuery` 的舊結果：** 新查詢完成前會保留上一次的結果，切換對象時要檢查資料屬於哪一筆，參考 `useScheduleContext` 比對 `traineeId` 的做法。
- **非同步資料的測試：** 元件測試要用 `findBy` 或 `waitFor`。整套測試一起跑時負載較高，按鈕「之後才會啟用」之類的斷言一定要用等待的寫法。
- **特殊字元與 BOM：** 用 shell heredoc 或 Python 寫檔時，反斜線和非 ASCII 字元可能被改壞。BOM 一律寫成 `String.fromCharCode(0xfeff)`，不要在原始碼中放字面上的 BOM 字元。
- **React Compiler：** lint 規則有啟用，但編譯器本身沒有開。

## 5. 下一步：M8

1. 先讀規格 §9（回報機制：唯一允許的外部連結是 Google 表單與 GitHub Issue，在新分頁開啟）、§5.6（設定頁）、§6.3（iOS 加入主畫面引導）。
2. 用 Plan 模式提出 M8 計畫，列出需要書回決定的取捨，等書回確認後才實作。
