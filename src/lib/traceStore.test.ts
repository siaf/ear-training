// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { clearTraces, dropTraces, pendingTraces, queueTrace } from './traceStore';
import type { QuestionTrace } from './questionTrace';

const trace = (id: string) => ({ id, session_id: 's', at: '2026-12-13T00:00:00Z', lesson: { id: 'l' }, answer: { right: true } }) as unknown as QuestionTrace;

describe('trace queue', () => {
  beforeEach(() => clearTraces());

  it('keeps traces until they are uploaded, once each', () => {
    queueTrace(trace('a'), 'A');
    queueTrace(trace('a'), 'A');
    queueTrace(trace('b'), 'B');
    expect(pendingTraces().map((t) => t.id)).toEqual(['a', 'b']);
    dropTraces(['a']);
    expect(pendingTraces().map((t) => t.id)).toEqual(['b']);
  });

  it('keeps only the newest 300', () => {
    for (let i = 0; i < 320; i++) queueTrace(trace(String(i)), 'x');
    const ids = pendingTraces().map((t) => t.id);
    expect(ids.length).toBe(300);
    expect(ids[0]).toBe('20');
  });
});
