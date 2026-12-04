// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Rest-timer alerts (§5.4 LG-3): vibration and a short tone made with Web Audio (no audio files).
let context: AudioContext | null = null;

/** Create or resume the audio context; call from a user gesture so iOS allows sound later. */
export function primeAudio(): void {
  const Ctor =
    globalThis.AudioContext ??
    (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return;
  try {
    context ??= new Ctor();
    if (context.state === 'suspended') void context.resume();
  } catch {
    context = null;
  }
}

export function beep(): void {
  if (!context) return;
  const now = context.currentTime;
  for (const [offset, freq] of [
    [0, 880],
    [0.25, 1320],
  ] as const) {
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.3, now + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.2);
    osc.connect(gain).connect(context.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.22);
  }
}

export function vibrate(): void {
  navigator.vibrate?.([200, 100, 200]);
}
