/** Tiny DOM helpers. Text is always set with textContent; only trusted static SVG uses innerHTML. */
type Attrs = Record<string, string | number | boolean | undefined | ((e: Event) => void)>;
type Child = Node | string | number | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, '').toLowerCase(), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k === 'html') el.innerHTML = String(v); // static, trusted markup only (icons)
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

export const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T | null;

export function toast(text: string, kind: '' | 'good' | 'bad' = '') {
  let box = $('.toasts');
  if (!box) document.body.append((box = h('div', { class: 'toasts', 'aria-live': 'polite' })));
  const t = h('div', { class: `toast ${kind}` }, text);
  box.append(t);
  setTimeout(() => t.remove(), 2600);
}

/** In-page dialog (the artifact frame blocks alert/confirm). */
export function dialog(title: string, body: Node | string, actions: { label: string; kind?: string; onClick?: () => void }[] = [{ label: 'Close' }]) {
  const close = () => scrim.remove();
  const panel = h('div', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('h2', {}, title), typeof body === 'string' ? h('p', {}, body) : body,
    h('div', { class: 'row', style: 'justify-content:flex-end;margin-top:12px' }, ...actions.map((a) => h('button', { class: `btn ${a.kind ?? ''}`, onclick: () => { a.onClick?.(); close(); } }, a.label))));
  const scrim = h('div', { class: 'scrim', onclick: (e: Event) => { if (e.target === scrim) close(); } }, panel);
  document.body.append(scrim);
  (panel.querySelector('button') as HTMLButtonElement | null)?.focus();
  return close;
}

export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); toast('Copied', 'good'); }
  catch { dialog('Copy this text', h('textarea', { class: 'input', rows: 8, readonly: true }, text)); }
}

/** Segmented control. */
export function seg<T extends string>(options: { value: T; label: string }[], value: T, onChange: (v: T) => void) {
  const wrap = h('div', { class: 'seg', role: 'group' });
  const render = (cur: T) => {
    wrap.replaceChildren(...options.map((o) => h('button', { type: 'button', 'aria-pressed': String(o.value === cur), onclick: () => { render(o.value); onChange(o.value); } }, o.label)));
  };
  render(value);
  return wrap;
}

export function range(label: string, min: number, max: number, step: number, value: number, onInput: (v: number) => void, fmt = (v: number) => v.toFixed(step < 1 ? 2 : 0)) {
  const out = h('output', {}, fmt(value));
  const input = h('input', { type: 'range', min, max, step, value, 'aria-label': label }) as HTMLInputElement;
  input.addEventListener('input', () => { const v = Number(input.value); out.textContent = fmt(v); onInput(v); });
  const set = (v: number) => { input.value = String(v); out.textContent = fmt(v); };
  return { el: h('label', { class: 'range' }, h('span', {}, label), input, out), set };
}
