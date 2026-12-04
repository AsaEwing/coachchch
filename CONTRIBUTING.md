# Contributing to coachchch／貢獻指南

Thank you for helping! 感謝你的參與！

## Ways to contribute／可以貢獻的方式

| Type／類型 | How／方式 | Needs CLA／需要 CLA |
|---|---|---|
| New exercise／新增動作 | In-app "Report" button (Google Form) or the *Exercise request* issue form | No — submissions are released under CC0 |
| Bug report／錯誤回報 | *Bug report* issue form | No |
| Feature idea／功能建議 | *Feature request* issue form | No |
| Translation／翻譯（`locales/*.json`） | Pull request | **Yes** |
| Code／程式碼 | Pull request | **Yes** |
| Exercise data／動作資料（`data/exercises/*.json`） | Pull request | No — CC0, see below |

## Contributor License Agreement (CLA)

Code and translation contributions require signing the [Individual CLA](CLA.md) once. When you open your first pull request, the **CLA Assistant** bot will post a link; the check passes after you agree. Pull requests without a signed CLA cannot be merged.

程式碼與翻譯的貢獻，需要簽署一次[個人貢獻者授權協議](CLA.md)。第一次開 PR 時，CLA Assistant 機器人會留言附上連結，同意後檢查即會通過。未簽署的 PR 無法合併。

You keep the copyright of your work. The CLA lets the project keep the option to update its license in the future.
你保有自己作品的著作權；CLA 讓專案保有日後調整授權的彈性。

## Exercise data／動作資料

- One exercise per file: `data/exercises/<id>.json`. 一個動作一個檔案。
- `id` is snake_case English and never reused (e.g. `bb_back_squat`). `id` 為 snake_case 英文，永不重複使用。
- Both `name["zh-TW"]` and `name["en"]` are required. 中英文名稱皆必填。
- By submitting exercise data you agree to release it under **CC0-1.0**. 提交動作資料即同意以 CC0-1.0 釋出。
- CI checks the JSON Schema, duplicate IDs and similar names automatically. CI 會自動檢查格式、重複 ID 與相似名稱。

## Development／開發

```bash
npm install
npm run dev      # local dev server
npm test         # unit tests (Vitest)
npm run e2e      # end-to-end tests (Playwright, incl. WebKit)
npm run lint     # ESLint + Prettier
```

- TypeScript `strict` mode.
- Every source file starts with an SPDX header:
  ```ts
  // SPDX-License-Identifier: AGPL-3.0-or-later
  // Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
  ```
- New dependencies must use a license compatible with AGPL-3.0 (MIT, BSD, Apache-2.0, ISC, MPL-2.0, LGPL, GPL-3.0, AGPL-3.0). "Non-commercial" licenses are not accepted. CI runs a license check.
  新相依套件必須與 AGPL-3.0 相容；不接受「非商用」授權的套件。

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `data:` (exercise library), `i18n:`, `chore:`.

## Privacy／隱私

Never include real trainee data in issues, pull requests, test fixtures or screenshots. Use made-up data.
Issue、PR、測試資料與截圖中，絕對不要包含真實學員資料，請使用虛構資料。

## Code of Conduct／行為準則

This project follows the [Contributor Covenant](https://www.contributor-covenant.org/) v2.1.

## Forks

Forks are welcome under AGPL-3.0-or-later. Please give your fork a different name and icon — see [TRADEMARK.md](TRADEMARK.md).
歡迎依 AGPL-3.0-or-later fork；fork 請改名並更換圖示，詳見 TRADEMARK.md。
