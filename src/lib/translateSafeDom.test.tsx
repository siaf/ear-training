import { describe, expect, it, vi } from 'vitest';
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

// What Chrome's translation does: every text node becomes <font><font>translation</font></font>,
// and the original text node leaves the page.
function translate(root: Node) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const t of texts) {
    if (!t.data.trim()) continue;
    const outer = document.createElement('font');
    const inner = document.createElement('font');
    inner.textContent = `[es] ${t.data}`;
    outer.appendChild(inner);
    t.parentNode!.replaceChild(outer, t);
  }
}

let show: (v: boolean) => void = () => {};
function Answer() {
  const [right, setRight] = useState(false);
  show = setRight;
  // A conditional text node next to static text, as in the lesson's feedback line.
  return <p>{right && 'Right! '}That was a Perfect 5th{right ? '.' : '?'}</p>;
}

async function renderTranslatedAndUpdate() {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<Answer />));
  translate(host);
  let error: unknown = null;
  try {
    flushSync(() => show(true));
    flushSync(() => show(false));
  } catch (e) {
    error = e;
  }
  return { host, error };
}

describe('pages a browser has translated', () => {
  it('break React without the patch (the bug)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { error } = await renderTranslatedAndUpdate();
    expect(String(error)).toMatch(/NotFoundError/);
  });

  it('keep working with it, and report it once', async () => {
    const { installTranslateSafeDom } = await import('./translateSafeDom');
    const report = vi.fn();
    installTranslateSafeDom(report);
    const { host, error } = await renderTranslatedAndUpdate();
    expect(error).toBeNull();
    expect(host.textContent).toContain('[es] That was a Perfect 5th');
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('change nothing on a page that is not translated', () => {
    const parent = document.createElement('div');
    const a = parent.appendChild(document.createElement('span'));
    const b = document.createElement('b');
    parent.insertBefore(b, a);
    expect(Array.from(parent.childNodes)).toEqual([b, a]);
    parent.removeChild(a);
    expect(Array.from(parent.childNodes)).toEqual([b]);
  });
});
