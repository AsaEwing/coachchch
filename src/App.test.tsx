// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App, { SOURCE_CODE_URL } from './App';
import { I18nProvider } from './i18n';

describe('App', () => {
  it('renders name, tagline and source link', () => {
    render(
      <I18nProvider locale="zh-TW">
        <App />
      </I18nProvider>,
    );
    expect(screen.getByRole('heading', { name: 'coachchch' })).toBeInTheDocument();
    const link = screen.getByRole('link', { name: '原始碼' });
    expect(link).toHaveAttribute('href', SOURCE_CODE_URL);
    expect(link).toHaveAttribute('target', '_blank');
  });
});
