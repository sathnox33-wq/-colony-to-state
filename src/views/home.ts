import { h } from '@/ui/dom';
import { mountPixi } from '@/app/pixi';
import { assets, content, contentVerified, saves } from '@/app/services';
import { RigView } from '@/rig/pixiRig';
import { HUMANOID } from '@/rig/humanoid';
import { solveRig } from '@/rig/solve';
import { Animator } from '@/rig/anim';

export async function homeView(el: HTMLElement) {
  const s = saves.state;
  const studied = Object.keys(s.facts).length;
  const stage = h('div', { class: 'stage', style: 'height:clamp(240px,38vh,360px);background:linear-gradient(#bfe7f6,#9fd88a 70%)' });
  const placeholders = assets.entries().length;
  el.append(
    h('section', { class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));align-items:center' },
      h('div', {},
        h('h1', {}, 'Colony to State'),
        h('p', { style: 'font-size:18px;max-width:34em' }, 'Study for your test with friends, in a world built from what you learn. Port Liberty is open: walk the town, meet its people, find its secrets and gather a party.'),
        h('div', { class: 'row' },
          h('a', { class: 'btn big', href: '#town' }, 'Enter Port Liberty'),
          h('a', { class: 'btn big sky', href: '#study' }, 'Test Prep'))),
      stage),
    h('h2', { style: 'margin-top:28px' }, 'Two ways to play'),
    h('div', { class: 'grid' },
      h('a', { class: 'panel card', href: '#study' },
        h('h3', {}, 'Test Preparation'), h('p', {}, 'All 100 questions, search, filters and quick checks. No walking needed.'), h('span', { class: 'badge ok' }, 'Preview ready')),
      h('a', { class: 'panel pine card', href: '#town' },
        h('h3', {}, 'Adventure Mode'), h('p', {}, 'Explore Port Liberty with friends, find lost pages and hidden places, and answer the Dispatch Board.'), h('span', { class: 'badge ok' }, 'Port Liberty open'))),
    h('h2', { style: 'margin-top:28px' }, 'Foundation status'),
    h('div', { class: 'grid' },
      status(contentVerified ? 'ok' : 'bad', 'Your 100 questions', contentVerified ? `Verified word for word (fingerprint ${content.fingerprint}).` : 'Changed! The questions no longer match the study guide.'),
      status('ok', 'Your progress', studied ? `${studied} facts studied, ${s.wallet.xp} XP, ${s.wallet.shillings} shillings.` : 'Nothing saved yet. Try a quick check in Test Prep.'),
      status('info', 'Art', `${placeholders} asset slots ready. All are placeholders until your custom art arrives.`)),
    h('h2', { style: 'margin-top:28px' }, 'Labs'),
    h('div', { class: 'grid' },
      tool('#rig', 'Rig Lab', 'Tune the character: parts, pivots, proportions, equipment and 25 animations.'),
      tool('#assets', 'Asset Lab', 'Every image slot, its exact size and anchor, and a drop-in preview for your own PNGs.'),
      tool('#multiplayer', 'Multiplayer Lab', 'Lobby codes, bots, quick chat and smooth movement over a simulated connection.'),
      tool('#saves', 'Saves', 'Your progress, backups, merging two devices and importing from the old app.'),
      tool('#design', 'Design system', 'Colours, type, buttons, panels and motion.')),
  );

  const { app, dispose } = await mountPixi(stage, 0x9fd88a);
  const view = new RigView(assets);
  app.stage.addChild(view.root);
  const anim = new Animator('front');
  const looks = ['wave', 'cheer', 'dance', 'bow', 'clap'];
  let i = 0, next = 2.5;
  const equipment = { hat: 'equip.hat.tricorn', body: 'equip.body.waistcoat', feet: 'equip.feet.boots', back: 'equip.back.satchel' };
  app.ticker.add((t) => {
    const dt = t.deltaMS / 1000;
    next -= dt;
    if (next <= 0) { anim.play(looks[i++ % looks.length]!); next = 4; }
    const pose = anim.update(dt);
    view.root.position.set(app.screen.width / 2, app.screen.height * 0.86);
    const k = Math.min(1.5, (app.screen.height * 0.66) / 260, app.screen.width / 300);
    view.root.scale.set(k);
    view.render(solveRig(HUMANOID, { dir: 'front', pose, equipment, hide: ['hair_front'] }));
  });
  return () => { view.destroy(); dispose(); };
}

function status(kind: 'ok' | 'bad' | 'info', title: string, text: string) {
  return h('div', { class: 'panel' }, h('div', { class: 'row' }, h('span', { class: `badge ${kind === 'bad' ? '' : kind}` }, kind === 'ok' ? 'OK' : kind === 'bad' ? 'Problem' : 'Note'), h('h3', { style: 'margin:0' }, title)), h('p', { style: 'margin:8px 0 0' }, text));
}
function tool(href: string, title: string, text: string) {
  return h('a', { class: 'panel wood card', href }, h('h3', {}, title), h('p', { style: 'margin:0' }, text));
}
