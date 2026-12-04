# coachchch

> coach, with an echo — 給私人教練用的本地優先訓練紀錄 PWA。

資料只存在你的裝置上（IndexedDB），沒有後端、沒有追蹤。完整規格見 [`docs/spec.md`](docs/spec.md)。

## 官方網站與自行架設

### 官方網站
- 官方網址：**`https://coachchch.hui.art`**
- 官方站由開發者個人免費維護，**不保證持續可用性**；請務必定期匯出 `.coachchch` 專案檔備份。
- 瀏覽器內的本地資料（IndexedDB）綁定在網站網址上；若切換不同網站（或換裝置），必須先在原網站**匯出專案檔**，再到新網站**匯入**。

### 自行架設（Self-Hosting）
- **商標與改名規定**：任何非官方架設的公開網站（**無論是否修改程式**）都**不得**使用 `coachchch` 名稱與官方圖示，必須改名並更換圖示；可以做事實陳述，例如說明「基於 coachchch 開發」或「相容 `.coachchch` 檔案格式」。詳見 [`TRADEMARK.md`](TRADEMARK.md) 與 [`docs/deploy.md`](docs/deploy.md)。
- **開源授權義務**：程式碼採用 **AGPL-3.0-or-later**，若修改後公開透過網路提供服務，必須同時公開修改後的完整原始碼。
- **責任歸屬**：自行架設網站的維運、資料保存與資訊安全，一律由架設者自行負責。

## Official Site & Self-Hosting

### Official Site
- Official URL: **`https://coachchch.hui.art`**
- The official site is maintained personally by the developer free of charge with **no uptime guarantee**. Please back up your `.coachchch` project file regularly.
- Browser storage (IndexedDB) is scoped to the site origin. When moving to another site or device, **export** your project file first and **import** it on the new site.

### Self-Hosting
- **Trademark & rebranding**: Any unofficial public site — **whether modified or unmodified** — **must not** use the `coachchch` name or official icons; you must rename it and replace the icons. Factual statements such as “Built on coachchch” or “Compatible with the `.coachchch` file format” are allowed. See [`TRADEMARK.md`](TRADEMARK.md) and [`docs/deploy.md`](docs/deploy.md).
- **License obligation**: The source code is licensed under **AGPL-3.0-or-later**. If you modify the code and offer it publicly over a network, you must make your modified source code publicly available.
- **Responsibility**: Operations, data availability, and security of any self-hosted instance are solely the responsibility of its operator.

## 開發

需要 Node.js 24 以上。

```sh
npm install
npm run dev        # 開發伺服器
npm test           # 單元測試（Vitest）
npm run e2e        # E2E（Playwright：Chromium、Firefox、WebKit）
npm run lint       # ESLint + Prettier + SPDX 標頭檢查
npm run build      # 建置到 dist/
npm run licenses   # 相依套件授權檢查並產生 THIRD_PARTY_NOTICES.txt
npm run bench      # 10 萬組壓力測試
```

## 授權

- 程式碼：[AGPL-3.0-or-later](LICENSE)
- 動作資料：[CC0-1.0](data/LICENSE)
- 文件：[CC BY 4.0](docs/LICENSE)
- 名稱與圖示：見 [TRADEMARK.md](TRADEMARK.md)

貢獻方式見 [CONTRIBUTING.md](CONTRIBUTING.md)。
