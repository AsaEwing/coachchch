// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { LibraryExercise } from '../../domain/schema/library';
import { isClosedDbError, isVersionError } from '../../storage';
import { useRepo } from '../app/repo';
import {
  customToPicker,
  fetchLibrary,
  LibraryContext,
  type LibraryStatus,
  type LibraryValue,
  type PickerExercise,
} from './library';

export function LibraryProvider({
  load = fetchLibrary,
  children,
}: {
  load?: () => Promise<LibraryExercise[]>;
  children: ReactNode;
}) {
  const repo = useRepo();
  const [state, setState] = useState<{ status: LibraryStatus; library: LibraryExercise[] }>({
    status: 'loading',
    library: [],
  });
  useEffect(() => {
    let alive = true;
    load().then(
      (library) => alive && setState({ status: 'ready', library }),
      () => alive && setState({ status: 'error', library: [] }),
    );
    return () => {
      alive = false;
    };
  }, [load]);
  const custom = useLiveQuery(async () => {
    try {
      return await repo.list('customExercises');
    } catch (err) {
      if (isVersionError(err) || isClosedDbError(err)) return [];
      throw err;
    }
  }, [repo]);

  const value = useMemo<LibraryValue>(() => {
    const exercises: PickerExercise[] = [
      ...(custom ?? []).map(customToPicker),
      ...state.library.map((e) => ({ ...e, custom: false })),
    ];
    return { status: state.status, exercises, byId: new Map(exercises.map((e) => [e.id, e])) };
  }, [custom, state]);
  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}
