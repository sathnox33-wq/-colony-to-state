import { h } from '@/ui/dom';
import { ICON } from '@/ui/icons';
import { prefs } from '@/app/services';

export function moreView(el: HTMLElement) {
  const item = (href: string, icon: string, title: string, text: string) =>
    h('a', { class: 'panel card', href }, h('div', { class: 'row' }, h('span', { style: 'width:28px;height:28px;display:inline-block', html: icon }), h('h3', { style: 'margin:0' }, title)), h('p', { style: 'margin:0' }, text));
  const motion = h('input', { type: 'checkbox', id: 'rm', checked: prefs.reducedMotion, style: 'width:24px;height:24px' }) as HTMLInputElement;
  motion.addEventListener('change', () => (prefs.reducedMotion = motion.checked));
  el.append(
    h('h1', {}, 'More'),
    h('div', { class: 'grid' },
      item('#assets', ICON.box, 'Asset Lab', 'Image slots, sizes and drop-in previews.'),
      item('#saves', ICON.save, 'Saves', 'Progress, backups and the old app import.'),
      item('#design', ICON.palette, 'Design system', 'Colours, type, buttons and panels.')),
    h('div', { class: 'panel', style: 'margin-top:16px' }, h('h3', {}, 'Settings'), h('label', { class: 'row', for: 'rm' }, motion, 'Reduce motion')),
  );
}
