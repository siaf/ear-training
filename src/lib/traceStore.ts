// Question traces waiting to go to Supabase (`question_traces`). They're kept on the device
// first, so a learner who signs in after a few lessons uploads those too; syncEngine sends
// them for signed-in learners and drops them once stored. Capped, oldest first, so the queue
// can't crowd out progress in localStorage.

import type { QuestionTrace } from './questionTrace';

const KEY = 'fifths.traceQueue';
const MAX_TRACES = 300;
const MAX_CHARS = 1_200_000;

export interface QueuedTrace {
  id: string;
  session_id: string;
  level_id: string;
  correct: boolean | null;
  at: string;
  trace: QuestionTrace;
  text: string;
}

const listeners = new Set<() => void>();

function read(): QueuedTrace[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as QueuedTrace[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function write(list: QueuedTrace[]): void {
  let out = list.slice(-MAX_TRACES);
  let json = JSON.stringify(out);
  while (json.length > MAX_CHARS && out.length > 1) {
    out = out.slice(Math.ceil(out.length / 10));
    json = JSON.stringify(out);
  }
  try {
    localStorage.setItem(KEY, json);
  } catch {
    // Storage full: keep the newest half.
    try { localStorage.setItem(KEY, JSON.stringify(out.slice(-Math.floor(out.length / 2)))); } catch { /* give up */ }
  }
}

export function queueTrace(trace: QuestionTrace, text: string): void {
  const list = read();
  if (list.some((t) => t.id === trace.id)) return;
  list.push({ id: trace.id, session_id: trace.session_id, level_id: trace.lesson.id, correct: trace.answer.right, at: trace.at, trace, text });
  write(list);
  listeners.forEach((fn) => fn());
}

export function pendingTraces(): QueuedTrace[] {
  return read();
}

export function dropTraces(ids: string[]): void {
  if (!ids.length) return;
  const gone = new Set(ids);
  write(read().filter((t) => !gone.has(t.id)));
}

export function clearTraces(): void {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

export function subscribeTraces(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
