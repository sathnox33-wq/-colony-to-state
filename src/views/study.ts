import { h, seg, toast } from '@/ui/dom';
import { content, saves } from '@/app/services';
import { present, isCorrect, type PresentedQuestion } from '@/content/present';
import { mulberry32 } from '@/core/rng';
import type { CanonicalQuestion } from '@/content/types';

const L = 'ABCD';

/**
 * Test Preparation preview. Stage 4 turns this into the full study system
 * (flashcards, practice tests, timeline, maps, printables, spaced repetition).
 */
export function studyView(el: HTMLElement) {
  let mode: 'check' | 'browse' = 'check';
  let part = 0;
  let query = '';
  const body = h('div', {});
  const rng = mulberry32((Date.now() ^ 0x51f0) >>> 0);

  const header = h('div', { class: 'row', style: 'justify-content:space-between;margin-bottom:12px' },
    h('div', {}, h('h1', { style: 'margin:0' }, 'Test Prep'), h('p', { class: 'muted', style: 'margin:0' }, 'Your 100 questions, exactly as written. Answer order is shuffled only when you practice.')),
    seg([{ value: 'check', label: 'Quick check' }, { value: 'browse', label: 'Browse all 100' }], mode, (v) => { mode = v; render(); }));
  const parts = seg([{ value: '0', label: 'All parts' }, ...content.parts.map((p) => ({ value: String(p.n), label: `${p.n}. ${p.short}` }))], '0', (v) => { part = Number(v); render(); });
  el.append(header, h('div', { style: 'margin-bottom:16px' }, parts), body);

  const pool = () => content.questions.filter((q) => !part || q.part === part);

  function pickNext(): CanonicalQuestion {
    const qs = pool();
    const w = qs.map((q) => { const f = saves.state.facts[q.id]; return f ? 1 + Math.max(0, 3 - f.streak) + Math.min(f.wrong, 4) : 4; });
    let t = w.reduce((a, b) => a + b, 0) * rng();
    for (let i = 0; i < qs.length; i++) { t -= w[i]!; if (t <= 0) return qs[i]!; }
    return qs[qs.length - 1]!;
  }

  let current: PresentedQuestion | null = null;
  let answered = -1;
  let keyHandler: ((e: KeyboardEvent) => void) | null = null;

  function renderCheck() {
    if (!current) current = present(pickNext(), rng);
    const p = current!;
    const f = saves.state.facts[p.q.id];
    const choose = (slot: number) => {
      if (answered >= 0) return;
      answered = slot;
      const ok = isCorrect(p, slot);
      saves.commitMany([
        { t: 'review', fact: p.q.id, ok, mode: 'test-prep.quick', format: 'canonical' },
        { t: 'currency', cur: 'xp', delta: ok ? 5 : 1, reason: 'study' },
      ]);
      toast(ok ? 'Correct! +5 XP' : 'Not quite. +1 XP for trying', ok ? 'good' : 'bad');
      renderCheck();
    };
    const opts = p.options.map((o, slot) => {
      const state = answered < 0 ? '' : slot === p.correctSlot ? 'green' : slot === answered ? 'red' : 'plain';
      return h('button', { class: `btn ${state || 'plain'}`, style: 'justify-content:flex-start;text-align:left;font-family:var(--font-body);font-weight:800;font-size:17px;text-shadow:none;min-height:56px;width:100%;white-space:normal', onclick: () => choose(slot), disabled: answered >= 0 && state === 'plain' },
        h('span', { class: 'chip', style: 'flex:none' }, String(slot + 1)), o);
    });
    const feedback = answered < 0 ? h('details', { class: 'muted' }, h('summary', {}, 'Need a hint?'), h('p', {}, p.q.hint)) :
      h('div', { class: `panel ${isCorrect(p, answered) ? 'pine' : ''}`, style: 'margin-top:12px' },
        h('h3', {}, isCorrect(p, answered) ? 'Correct!' : `The answer is ${L[p.q.answer]}: ${p.q.options[p.q.answer]}`),
        h('p', { style: 'margin:0' }, p.q.explanation),
        h('div', { class: 'row', style: 'margin-top:12px;justify-content:flex-end' }, h('button', { class: 'btn', onclick: () => { current = present(pickNext(), rng); answered = -1; renderCheck(); } }, 'Next question')));
    body.replaceChildren(
      h('div', { class: 'panel', style: 'max-width:820px' },
        h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', { class: 'badge info' }, `Question ${p.q.id} · Part ${p.q.part}`), h('span', { class: 'muted', style: 'font-size:14px' }, f ? `You: ${f.correct} right, ${f.wrong} wrong` : 'New')),
        h('h2', { style: 'margin:12px 0 16px;font-family:var(--font-body);font-weight:900;font-size:clamp(20px,2.6vw,26px);line-height:1.3' }, p.q.prompt),
        h('div', { class: 'stack' }, ...opts), feedback));
  }

  function renderBrowse() {
    const qn = query.trim().toLowerCase();
    const list = pool().filter((q) => !qn || [q.prompt, ...q.options, q.explanation, String(q.id)].some((s) => s.toLowerCase().includes(qn)));
    const search = h('input', { class: 'input', type: 'search', placeholder: 'Search questions, answers and explanations', value: query, 'aria-label': 'Search questions' }) as HTMLInputElement;
    search.addEventListener('input', () => { query = search.value; const pos = search.selectionStart; renderBrowse(); const s2 = body.querySelector('input'); s2?.focus(); s2?.setSelectionRange(pos, pos); });
    body.replaceChildren(
      h('div', { style: 'max-width:820px;margin-bottom:12px' }, search),
      h('p', { class: 'muted' }, `${list.length} of 100 questions`),
      h('div', { class: 'stack', style: 'max-width:820px' }, ...list.map((q) => {
        const f = saves.state.facts[q.id];
        return h('details', { class: 'panel' },
          h('summary', { style: 'cursor:pointer;display:flex;gap:10px;align-items:baseline' }, h('span', { class: 'chip', style: 'flex:none' }, String(q.id)), h('span', { style: 'font-weight:900' }, q.prompt)),
          h('ol', { type: 'A', style: 'margin:12px 0' }, ...q.options.map((o, i) => h('li', { style: i === q.answer ? 'font-weight:900;color:var(--pine)' : '' }, o, i === q.answer ? ' ✓' : ''))),
          h('p', {}, h('b', {}, 'Hint: '), q.hint), h('p', {}, h('b', {}, 'Why: '), q.explanation),
          h('p', { class: 'muted', style: 'margin:0;font-size:14px' }, f ? `Your record: ${f.correct} right, ${f.wrong} wrong, current streak ${f.streak}` : 'Not practiced yet'));
      })));
  }

  function render() {
    if (keyHandler) document.removeEventListener('keydown', keyHandler);
    keyHandler = null;
    if (mode === 'check') {
      current = present(pickNext(), rng); answered = -1;
      renderCheck();
      keyHandler = (e) => {
        if (e.target instanceof HTMLInputElement) return;
        const n = Number(e.key);
        if (n >= 1 && n <= 4) (body.querySelectorAll('.stack .btn')[n - 1] as HTMLButtonElement | undefined)?.click();
        if (e.key === 'Enter' && answered >= 0) (body.querySelector('.panel .row .btn') as HTMLButtonElement | null)?.click();
      };
      document.addEventListener('keydown', keyHandler);
    } else renderBrowse();
  }
  render();
  return () => { if (keyHandler) document.removeEventListener('keydown', keyHandler); };
}
