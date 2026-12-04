// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { createContext, useContext } from 'react';
import { FEEDBACK_CONFIG, type FeedbackConfig } from '../../domain/feedback';

export const FeedbackConfigContext = createContext<FeedbackConfig>(FEEDBACK_CONFIG);

export function useFeedbackConfig(): FeedbackConfig {
  return useContext(FeedbackConfigContext);
}
