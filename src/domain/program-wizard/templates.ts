// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import fullBodyA from '../../../data/templates/full-body-A.json';
import fullBodyB from '../../../data/templates/full-body-B.json';
import fullBodyC from '../../../data/templates/full-body-C.json';
import legs from '../../../data/templates/legs.json';
import lowerA from '../../../data/templates/lower-A.json';
import lowerB from '../../../data/templates/lower-B.json';
import pull from '../../../data/templates/pull.json';
import push from '../../../data/templates/push.json';
import upperA from '../../../data/templates/upper-A.json';
import upperB from '../../../data/templates/upper-B.json';
import { SplitTemplate, type SplitDayId } from './schema';

const RAW_TEMPLATES: readonly unknown[] = [
  fullBodyA,
  fullBodyB,
  fullBodyC,
  upperA,
  upperB,
  lowerA,
  lowerB,
  push,
  pull,
  legs,
];

export const SPLIT_TEMPLATE_LIST: readonly SplitTemplate[] = RAW_TEMPLATES.map((raw) =>
  SplitTemplate.parse(raw),
);

export const SPLIT_TEMPLATES: Readonly<Record<SplitDayId, SplitTemplate>> = Object.fromEntries(
  SPLIT_TEMPLATE_LIST.map((tpl) => [tpl.id, tpl]),
) as Record<SplitDayId, SplitTemplate>;
