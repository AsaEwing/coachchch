# coachchch 多語系術語表（Glossary）

> 規格依據：`docs/spec.md` §3、§10。
> 凡新增或修改 `src/i18n/locales/zh-TW.json` 與 `src/i18n/locales/en.json` 的介面字串時，請一律遵循本術語表，避免同一概念出現多種譯法。

## 核心領域名詞

| 繁體中文（台灣） | English | 說明與使用規範 |
|---|---|---|
| 專案檔 | Project file | 單一 `.coachchch` JSON 檔案，含完整專案資料 |
| 學生交換檔 | Trainee file | `scope: "trainee"` 的單一學生 `.coachchch` 檔案 |
| 教練模式 | Coach mode | 多位學生管理模式 |
| 無教練模式 | Solo mode | 單一自主訓練者模式 |
| 學生 | Trainee | 固定使用 `Trainee`（不用 Client / Student） |
| 課程計畫 | Program | 固定使用 `Program`（不用 Plan / Routine） |
| 課表範本 | Program template / Template | 不屬於特定學生的計畫範本 |
| 週 | Week | 課程計畫中的一週（縮寫如 `W1`） |
| 訓練日 | Training day / Day | 某一週裡的一次訓練（縮寫如 `D2`） |
| 動作 | Exercise | 動作庫中的項目 |
| 自訂動作 | Custom exercise | 使用者建立的動作（`custom:` 前綴） |
| 動作庫 | Exercise library | 內建與自訂動作清單 |
| 組 | Set | 單組（熱身組 Warm-up、正式組 Working、遞減組 Drop、力竭組 To failure） |
| 次數 | Reps | 反覆次數（複數固定 `Reps`，單數 `rep`） |
| 重量／負重 | Load | 外加重量或負重欄位固定用 `Load`；個人紀錄標示可用 `Best load` / `PR weight` |
| 體重 | Bodyweight | 學員自身體重 |
| 超級組 | Superset | 連續輪流執行的動作群組（A1、A2…） |
| 訓練紀錄 | Session / Training log | 單次訓練固定用 `Session`（不用 Workout）；整體歷史紀錄稱 `Training log` 或 `Training history` |
| 自由訓練 | Free session | 不綁定課表的訓練紀錄 |
| 目標／實際 | Target / Actual | 課表計畫值 vs 實際執行值 |
| 器材設定檔 | Equipment profile | 描述器材單位與可用重量的設定檔（Fixed increment / Explicit list / Bar + plates） |
| 重量類型 | Load type | `External load`、`Bodyweight`、`Bodyweight + load`、`Assisted`、`Time`、`Distance` |
| 動作類型 | Mechanic | `Compound`（複合）、`Isolation`（孤立） |
| 單側動作 | Unilateral | 每側分開計算次數 |

## 強度與計算縮寫（中英文保留原文）

| 縮寫 | 中文介面寫法 | 英文介面寫法 | 說明 |
|---|---|---|---|
| 1RM | 1RM | 1RM | 一次最大反覆重量 |
| %1RM | %1RM | %1RM | 以 1RM 百分比指定重量 |
| e1RM | e1RM | e1RM | 推估的 1RM（不存檔，即時計算） |
| RPE | RPE | RPE | 自覺運動強度（Rate of Perceived Exertion） |
| RIR | RIR | RIR | 保留次數（Reps in Reserve） |
| PR | PR | PR | 個人最佳紀錄（Personal Record） |
| kg / lb | kg / lb | kg / lb | 一律小寫、數值與單位間留一個半形空白（如 `100 kg`） |

## 日期與數字格式規範（§10）

- **一般介面日期**：一律使用 `Intl.DateTimeFormat(locale, { dateStyle: 'medium' })`（繁中如 `2026年12月2日`，英文如 `Dec 2, 2026`，避免美式數字月/日混淆）。
- **緊湊空間日期**（圖表軸、週表欄位）：使用 `Intl.DateTimeFormat(locale, { month: 'numeric', day: 'numeric' })`。
- **數值與百分比**：一律使用 `Intl.NumberFormat(locale, ...)`。
- **檔名、CSV、AI Markdown、`<input type="date">`** 與資料儲存：維持 ISO 8601 `YYYY-MM-DD`，不受語系格式化影響。
