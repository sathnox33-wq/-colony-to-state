import { h, toast, dialog } from '@/ui/dom';
import { prefs } from '@/app/services';

export function designView(el: HTMLElement) {
  const sw = (name: string, v: string) => h('div', { style: 'display:grid;gap:4px' }, h('div', { style: `height:56px;border-radius:12px;background:var(${v});border:3px solid rgba(0,0,0,.15)` }), h('b', { style: 'font-size:14px' }, name), h('code', { style: 'font-size:12px' }, v));
  const motion = h('input', { type: 'checkbox', checked: prefs.reducedMotion, style: 'width:24px;height:24px' }) as HTMLInputElement;
  motion.addEventListener('change', () => (prefs.reducedMotion = motion.checked));
  el.append(
    h('h1', {}, 'Design system: Sunpine'),
    h('p', { class: 'muted', style: 'max-width:60em' }, 'Every colour, size and motion value lives in one tokens file. The look is placeholder-friendly: chunky, warm and readable at phone size, ready for your final art.'),
    h('h2', {}, 'Colour'),
    h('div', { style: 'display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(110px,1fr))' },
      sw('Pine', '--pine'), sw('Deep pine', '--pine-deep'), sw('Tobacco', '--tobacco'), sw('Longleaf gold', '--gold'), sw('Carolina sky', '--sky'), sw('Cream', '--cream'), sw('Wood', '--wood'), sw('Ink', '--ink'), sw('Clay', '--clay')),
    h('h3', { style: 'margin-top:16px' }, 'Rarity'),
    h('div', { class: 'row' }, ...['common', 'uncommon', 'rare', 'epic', 'legendary', 'mastery'].map((r) => h('span', { class: 'badge', style: `background:var(--r-${r})` }, r))),
    h('h2', { style: 'margin-top:24px' }, 'Type'),
    h('div', { class: 'panel' }, h('h1', {}, 'Lilita One for titles'), h('h2', {}, 'Section heading'), h('h3', {}, 'Card heading'), h('p', {}, 'Nunito for reading. Body text is 16px or larger, and nothing is smaller than 13px, so questions stay easy to read on a phone.')),
    h('h2', { style: 'margin-top:24px' }, 'Buttons'),
    h('div', { class: 'row' }, h('button', { class: 'btn' }, 'Primary'), h('button', { class: 'btn green' }, 'Go'), h('button', { class: 'btn sky' }, 'Info'), h('button', { class: 'btn red' }, 'Danger'), h('button', { class: 'btn plain' }, 'Plain'), h('button', { class: 'btn', disabled: true }, 'Disabled')),
    h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'btn small' }, 'Small'), h('button', { class: 'btn big' }, 'Big button')),
    h('h2', { style: 'margin-top:24px' }, 'Panels'),
    h('div', { class: 'grid' }, h('div', { class: 'panel' }, h('h3', {}, 'Parchment'), h('p', { style: 'margin:0' }, 'Default for reading and study.')), h('div', { class: 'panel wood' }, h('h3', {}, 'Wood'), h('p', { style: 'margin:0' }, 'Menus and the game frame.')), h('div', { class: 'panel pine' }, h('h3', {}, 'Pine'), h('p', { style: 'margin:0' }, 'Success and nature.')), h('div', { class: 'panel night' }, h('h3', {}, 'Lanternfall night'), h('p', { style: 'margin:0' }, 'Dungeons, night and boss arenas.'))),
    h('h2', { style: 'margin-top:24px' }, 'Bars and chips'),
    h('div', { class: 'panel stack' }, h('div', { class: 'bar' }, h('i', { style: 'width:64%' })), h('div', { class: 'bar hp' }, h('i', { style: 'width:38%' })), h('div', { class: 'bar gold' }, h('i', { style: 'width:82%' })), h('div', { class: 'row' }, h('span', { class: 'chip' }, 'Level 7'), h('span', { class: 'chip light' }, '120 shillings'), h('span', { class: 'badge ok' }, 'Real history'), h('span', { class: 'badge legend' }, 'Legend'))),
    h('h2', { style: 'margin-top:24px' }, 'Feedback and motion'),
    h('div', { class: 'row' }, h('button', { class: 'btn green', onclick: () => toast('Correct! +5 XP', 'good') }, 'Toast'), h('button', { class: 'btn plain', onclick: () => dialog('A dialog', 'Dialogs are built into the page, so they work everywhere.') }, 'Dialog'), h('label', { class: 'row', style: 'font-weight:800' }, motion, 'Reduce motion')),
  );
}
