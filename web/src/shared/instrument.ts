import type { ProfilerOnRenderCallback } from 'react';

export type RenderRecord = { id: string; phase: string; actualDuration: number; t: number };
export type TextRecord = { panel: number; t: number; len: number };

declare global {
  interface Window {
    __renders: RenderRecord[];
    __textLog: TextRecord[];
    __openedAt?: number;
    __firstChunkAt?: number;
    __doneAt?: number;
    __errors: { panel: number; t: number; message: string }[];
  }
}

window.__renders = [];
window.__textLog = [];
window.__errors = [];

const params = new URLSearchParams(location.search);
export const config = params.get('config') === 'cached' ? 'cached' : 'default';
export const double = params.get('double') === '1';
export const variant = params.get('variant') ?? 'main';

/** Called when a ticket is opened: resets the per-visit timing marks. */
export function markOpened() {
  window.__renders = [];
  window.__textLog = [];
  window.__errors = [];
  window.__openedAt = performance.now();
  window.__firstChunkAt = undefined;
  window.__doneAt = undefined;
}

export const onRender: ProfilerOnRenderCallback = (id, phase, actualDuration) => {
  window.__renders.push({ id, phase, actualDuration, t: performance.now() });
};

/** Called after every commit where the visible text changed. */
export function markText(panel: number, len: number) {
  const t = performance.now();
  window.__textLog.push({ panel, t, len });
  if (len > 0 && window.__firstChunkAt === undefined) window.__firstChunkAt = t;
  window.__doneAt = t; // time of the last visible text change
}

export function markError(panel: number, message: string) {
  window.__errors.push({ panel, t: performance.now(), message });
}
