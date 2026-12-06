# coachchch 部署指南（Cloudflare Workers Static Assets）

> 規格依據：`docs/spec.md` §11.3、§12。
> 本專案為純靜態 SPA，託管於 **Cloudflare Workers Static Assets**（設定檔：`wrangler.jsonc`），官方正式網址為 **`https://coachchch.hui.art`**。

> ⚠️ **自行架設前請先閱讀 [`TRADEMARK.md`](../TRADEMARK.md)**：任何非官方架設的公開網站（無論是否修改程式）都不得使用 `coachchch` 名稱與官方圖示，必須先改名並更換圖示（可註明「基於 coachchch 開發」或「相容 `.coachchch` 檔案格式」）。
>
> **改名與更換圖示時需要修改的位置：**
> 1. **PWA Manifest**：`vite.config.ts` 中的 `VitePWA({ manifest: { name, short_name, description, icons } })`
> 2. **HTML 標題**：`index.html` 的 `<title>` 與 `<meta name="description">`
> 3. **多語系介面名稱**：`src/i18n/locales/zh-TW.json` 與 `src/i18n/locales/en.json` 的 `app.name`（及相關品牌描述字串）
> 4. **圖示檔案**：替換 `public/` 下的 `favicon.svg`、`apple-touch-icon.png`、`pwa-192.png`、`pwa-512.png`、`maskable-512.png`
> 5. **原始碼連結（AGPL-3.0 第 13 條）**：若修改了程式碼，請將 `src/App.tsx` 與 `src/features/settings/SettingsPage.tsx` 的 `SOURCE_CODE_URL` 指向你公開修改後原始碼的儲存庫。

---

## ⚠️ 重要提醒：上線後不可再更換網域

瀏覽器中的本地資料庫（IndexedDB）與快取（Service Worker）**嚴格綁定在來源網域（Origin）上**。

- 一旦正式開放使用後更改網域，既有使用者在舊網域累積的訓練紀錄將無法在新網域直接讀取，必須手動匯出 `.coachchch` 專案檔再於新網域匯入。
- 因此**正式公開前務必完成自訂網域 `coachchch.hui.art` 設定，並停用或轉址預設的 `*.workers.dev` 網址**，避免使用者不小心在預設網址上累積資料。

---

## 步驟一：於 Cloudflare 後台連結 GitHub Repository

1. 登入 [Cloudflare Dashboard](https://dash.cloudflare.com/)。
2. 左側選單選擇 **Compute (Workers) → Workers & Pages**，點擊 **Create**。
3. 選擇 **Continue with GitHub**（透過 Git Integration 部署 Workers），授權並選取 `AsaEwing/coachchch`。
4. 專案設定：
   - **Project / Worker name**：`coachchch`（與 `wrangler.jsonc` 的 `name` 一致）
   - **Production branch**：`main`
   - **Build command**：`npm run build`
   - **Deploy command**：`npx wrangler deploy`（Cloudflare Workers Git Builds 預設會讀取根目錄的 `wrangler.jsonc`，其已設定 `assets.directory = "./dist"` 與 `not_found_handling = "single-page-application"`）
   - **Node.js version**：建議於環境變數設定 `NODE_VERSION = 24`（或 `>= 22`）
5. 點擊 **Save and Deploy** 完成首次建置。

---

## 步驟二：綁定自訂網域 `coachchch.hui.art`

> ⚠️ **注意（Cloudflare Workers 限制）**：Cloudflare Workers 的 Custom Domain 要求**主網域的 DNS Zone 必須託管在同一個 Cloudflare 帳號上**；若網域仍留在外部 DNS 服務商，手動新增外部 CNAME 記錄**無效**。請先將主網域（例如 `hui.art`）的 Nameserver 轉由 Cloudflare 代管，再新增 Custom Domain。

1. 確認主網域 `hui.art` 的 DNS Zone 已加入同一個 Cloudflare 帳號並生效（Active）。
2. 進入剛建立的 `coachchch` Worker 頁面 → **Settings → Domains & Routes**。
3. 點擊 **Add** → 選擇 **Custom domain**，輸入 **`coachchch.hui.art`**，Cloudflare 會自動建立對應記錄並核發 SSL 憑證。
4. 等待憑證狀態變為 **Active**，用瀏覽器開啟 `https://coachchch.hui.art` 確認首頁、PWA manifest 與離線快取皆正常載入。

---

## 步驟三：停用或轉址 `*.workers.dev` 預設網址

為避免使用者從 `coachchch.<account>.workers.dev` 開啟並累積資料，`wrangler.jsonc` 已預設 `"workers_dev": false` 停用正式環境的 `*.workers.dev` 路由（同時保留 `"previews": {}` 供 PR 預覽建置使用）：

### 做法 1（推薦，預設已設定）：停用 `workers.dev` 路由
1. `wrangler.jsonc` 已設定 `"workers_dev": false`；也可在 `coachchch` Worker 頁面 → **Settings → Domains & Routes** 確認 `*.workers.dev` 為 **Disabled**。

### 做法 2：透過 Cloudflare Redirect Rule 將預設網址 301 轉址
若希望有人誤開舊的預覽／預設網址時自動導向正式網域，可在 Cloudflare 規則中設定：
- 來源主機符合 `coachchch.<account>.workers.dev`
- 301 Permanent Redirect 至 `https://coachchch.hui.art${http.request.uri.path}`

---

## 步驟四：驗證安全標頭與 PR 預覽網址

### 1. 安全標頭（`public/_headers`）
`npm run build` 會自動將 `public/_headers` 複製至 `dist/_headers`，Cloudflare Workers Static Assets 會自動套用下列標頭：
- `Content-Security-Policy`：限制所有資源與腳本僅來自 `'self'`（`script-src 'self'`、`img-src 'self' data: blob:`、`connect-src 'self'`、`worker-src 'self'`、`frame-ancestors 'none'`，不含任何第三方追蹤或外部 script）
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`（不啟用 `preload`）
- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Resource-Policy: same-origin`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: no-referrer`
- `Permissions-Policy`（停用 `camera`、`microphone`、`geolocation`、`payment`、`usb`）
- `X-Frame-Options: DENY`

上線後可用瀏覽器 DevTools → Network 檢查 `https://coachchch.hui.art/` 的回應標頭，並確認 Console 沒有 CSP 錯誤。

### 2. PR 預覽網址（Preview Deployments）
- 連結 GitHub 後，每次開 Pull Request 都會自動觸發 Cloudflare Preview Build 並產生專屬預覽網址（需 `wrangler.jsonc` 設定 `"previews": {}`）。
- 預覽網址僅供開發與審查測試使用，**請勿將正式學員資料存放在 PR 預覽網址上**。

---

## 步驟五：上線後最後確認清單

- [ ] `https://coachchch.hui.art` 可正常開啟且無 Console／CSP 錯誤
- [ ] `https://coachchch.hui.art/manifest.webmanifest` 的 `display` 為 `standalone`
- [ ] `https://coachchch.hui.art/schema/coachchch.v3.schema.json` 可正常下載
- [ ] `*.workers.dev` 正式路由已停用或轉址
- [ ] （選填）建立專案專用 Google 表單後，填入 `config/feedback.json` 並推送更新

---

## PWA 版本升級與舊版過渡說明

### 1. 既有使用者從 M12（`9ed3549`）以前版本過渡至 v0.1.0 正式版
- M12（含）以前的版本在 `vite.config.ts` 中同時使用 `registerType: 'autoUpdate'` 與 `injectRegister: false`，導致新部署的 Service Worker 會停留在 `waiting` 狀態而不會主動彈出更新提示。
- **既有使用者的過渡方式**：無需清除資料（保留所有本地訓練紀錄），只要**完全關閉所有 `coachchch.hui.art` 瀏覽器分頁與已安裝的 PWA 視窗，再重新開啟 App**，瀏覽器即會自動啟用新版 Service Worker 並套用新版。

### 2. 套用新版後的持續更新與升級保護機制
- **Service Worker 提示更新**：`vite.config.ts` 已改為 `registerType: 'prompt'`。當前景恢復（防抖 60 秒）或背景檢查偵測到新版時，頂部會顯示「有新版本可用」橫幅與「立即更新」按鈕，點擊後送出 `SKIP_WAITING` 並自動重載套用。
- **訓練進行中保護**：使用者位於訓練紀錄頁（`/sessions/:id`）時，**絕不強制或自動重新載入**，改以溫和提示提醒於結束訓練後再更新。
- **IndexedDB 跨分頁保護**：
  - 舊分頁收到 `versionchange` 時會立刻關閉資料庫連線以釋放鎖定：僅於無未儲存輸入的檢視頁（首頁、學生頁、分析、進度、範本、1RM、動作庫、設定非編輯狀態）自動重新整理；若位於訓練頁、課表編輯、學生表單、課表精靈或開啟對話框／聚焦輸入欄時，改顯示手動重新整理橫幅。
  - 新分頁若遭其他分頁阻塞（`blocked`），顯示「請關閉其他 coachchch 分頁」提示頁，待舊分頁關閉後自動恢復或點按重新整理。
- **高版本資料保護**：`kv.schemaVersion` 與 Dexie `VersionError` 雙重檢核；若本地資料版本高於目前開啟的 App bundle，畫面會顯示「請更新 App」與更新重載按鈕，避免舊程式誤讀新資料。

### 3. 已知平台限制
- **Android 已安裝 PWA（WebAPK）底部系統導覽列顏色**：一般 Android Chrome 瀏覽器分頁與 iOS Safari 的頁面背景、`<meta name="theme-color">`、`<meta name="color-scheme">` 與底部導覽列皆會即時跟隨 12 組主題切換；惟已透過「加入主畫面」安裝的 Android WebAPK，系統底部導覽列顏色由安裝時 `manifest.webmanifest` 的靜態 `background_color`（目前為預設青瓷暗色 `#26343c`）決定，Chromium 尚未支援於執行期動態變更 WebAPK 系統導覽列色（參見 `GoogleChrome/android-browser-helper#636`），因此在已安裝的 Android App 內切換明亮模式時，系統手勢列下方仍可能顯示深色帶。
