# coachchch

> coach, with an echo — 給私人教練用的本地優先訓練紀錄 PWA。

資料只存在你的裝置上（IndexedDB），沒有後端、沒有追蹤。完整規格見 [`docs/spec.md`](docs/spec.md)。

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
```

## 授權

- 程式碼：[AGPL-3.0-or-later](LICENSE)
- 動作資料：[CC0-1.0](data/LICENSE)
- 文件：[CC BY 4.0](docs/LICENSE)
- 名稱與圖示：見 [TRADEMARK.md](TRADEMARK.md)

貢獻方式見 [CONTRIBUTING.md](CONTRIBUTING.md)。
