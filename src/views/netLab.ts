import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { h, seg, toast, copyText } from '@/ui/dom';
import { mountPixi } from '@/app/pixi';
import { assets } from '@/app/services';
import { RigView } from '@/rig/pixiRig';
import { HUMANOID } from '@/rig/humanoid';
import { solveRig } from '@/rig/solve';
import { Animator } from '@/rig/anim';
import type { Dir } from '@/rig/types';
import { LocalServer } from '@/net/local';
import { TabsTransport } from '@/net/tabs';
import { NetClient } from '@/net/client';
import { Bot } from '@/net/bots';
import { makeName } from '@/net/names';
import { PHRASES, EMOTES, phraseText } from '@/net/quickchat';
import { GOOD_LINK, PHONE_LINK } from '@/net/transport';
import { mulberry32 } from '@/core/rng';
import { clamp } from '@/core/math';

const WORLD = { w: 1800, h: 1100 };
const SPEED = 300;
const BAD_LINK = { latency: 250, jitter: 150, loss: 0.1 };

interface Avatar { id: string; view: RigView; anim: Animator; label: Text; bubble: Text; bubbleT: number; ring: Graphics; x: number; y: number; dir: Dir; flip: boolean; color: string }

export async function netLabView(el: HTMLElement) {
  const rng = mulberry32((Date.now() ^ 0xbeef) >>> 0);
  const myInfo = { id: '', name: makeName(rng), color: '#F2C14E' };
  let mode: 'local' | 'tabs' = 'local';
  let server = new LocalServer();
  let net: NetClient | null = null;
  const bots: Bot[] = [];
  const me = { x: 560 + rng() * 120, y: 540 + rng() * 30, dir: 'front' as Dir, flip: false, anim: 'idle' };
  let target: { x: number; y: number } | null = null;
  const keys = new Set<string>();
  const joy = { active: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0, t0: 0 };

  // ---------- UI ----------
  const stage = h('div', { class: 'stage', style: 'background:#9fd88a' });
  const codeOut = h('div', { class: 'display', style: 'font-size:34px;letter-spacing:.12em' }, '------');
  const playersOut = h('ul', { style: 'margin:0;padding-left:20px' });
  const rttOut = h('span', { class: 'chip light' }, 'Ping -');
  const codeIn = h('input', { class: 'input', placeholder: 'Lobby code', 'aria-label': 'Lobby code', maxlength: 9, autocapitalize: 'characters', style: 'max-width:12em;text-transform:uppercase' }) as HTMLInputElement;
  const lobbyBox = h('div', { class: 'stack' });
  const chatBar = h('div', { class: 'seg' }, ...PHRASES.map((p) => h('button', { type: 'button', onclick: () => net?.chat(p.id) }, p.text)));
  const emoteBar = h('div', { class: 'seg' }, ...EMOTES.map((e) => h('button', { type: 'button', onclick: () => { net?.emote(e); avatars.get(net?.me ?? '')?.anim.play(e); } }, e)));
  const chestBtn = h('button', { class: 'btn small', onclick: () => tryChest() }, 'Open the chest');

  const refreshLobby = () => {
    const L = net?.lobby;
    codeOut.textContent = L?.code ?? '------';
    playersOut.replaceChildren(...(L?.players ?? []).map((p) => h('li', {}, p.name, p.id === net?.me ? ' (you)' : '', p.id === L?.host ? ' · host' : '')));
    lobbyBox.classList.toggle('hide', !L);
  };

  function connect() {
    net?.dispose();
    bots.splice(0).forEach((b) => b.net.dispose());
    for (const [id, a] of avatars) if (id !== 'me') { a.view.destroy(); a.label.destroy(); a.bubble.destroy(); a.ring.destroy(); avatars.delete(id); }
    if (mode === 'local') { server = new LocalServer(); net = new NetClient(server.connect()); }
    else {
      if (!TabsTransport.supported()) { toast('This browser cannot link tabs', 'bad'); return null; }
      net = new NetClient(new TabsTransport());
    }
    const n = net;
    n.on('joined', () => { refreshLobby(); toast(`Joined lobby ${n.lobby!.code}`, 'good'); });
    n.on('peerJoin', (p) => { refreshLobby(); toast(`${p.name} joined`); });
    n.on('peerLeave', (id) => { refreshLobby(); const a = avatars.get(id); if (a) { a.view.destroy(); a.label.destroy(); a.bubble.destroy(); a.ring.destroy(); avatars.delete(id); } });
    n.on('chat', (c) => { const a = c.from === n.me ? avatars.get('me') : avatars.get(c.from); if (a) { a.bubble.text = phraseText(c.phrase) ?? ''; a.bubbleT = 3; } });
    n.on('emote', (e) => avatars.get(e.from)?.anim.play(e.emote));
    n.on('denied', (d) => toast(d.reason, 'bad'));
    n.on('corrected', (s) => { me.x = s.x; me.y = s.y; target = null; });
    n.on('world', (w) => { if (w.key === 'chest.square') { chestOpen = true; toast(w.v.by === n.me ? 'You opened the chest!' : 'A friend opened the chest first', w.v.by === n.me ? 'good' : ''); } });
    n.on('error', (m) => toast(m, 'bad'));
    return n;
  }

  const create = () => { const n = connect(); if (!n) return; chestOpen = false; n.create(myInfo); };
  const join = () => {
    const n = connect(); if (!n) return;
    chestOpen = false;
    n.join(codeIn.value, myInfo);
    setTimeout(() => { if (net === n && !n.lobby) toast(mode === 'tabs' ? 'No answer. Create the lobby in the other tab first.' : 'No lobby with that code here. Bots live on this device only.', 'bad'); }, 2500);
  };
  const addBot = () => {
    if (mode !== 'local' || !net?.lobby) { toast(mode === 'local' ? 'Create a lobby first' : 'Bots are for single-device testing', 'bad'); return; }
    if (net.lobby.players.length >= net.lobby.max) { toast('Lobbies hold 4 players', 'bad'); return; }
    const b = new Bot(new NetClient(server.connect()), Math.floor(rng() * 1e9), WORLD);
    b.net.join(net.lobby.code, b.info);
    bots.push(b);
  };
  const removeBot = () => { const b = bots.pop(); b?.net.dispose(); };

  let chestOpen = false;
  const CHEST = { x: 1120, y: 560 };
  const tryChest = () => {
    if (!net?.lobby) return toast('Create or join a lobby first', 'bad');
    if (Math.hypot(me.x - CHEST.x, me.y - CHEST.y) > 140) return toast('Walk up to the chest first', 'bad');
    if (chestOpen) return toast('Already opened');
    net.setWorld('chest.square', 'open', 0);
  };

  el.append(
    h('h1', {}, 'Multiplayer Lab'),
    h('p', { class: 'muted', style: 'max-width:62em' }, 'Tests the real multiplayer protocol before the online service arrives in Stage 5: lobby codes, joining, movement smoothing, quick chat, emotes and shared world state, with the server checking every move. Move with WASD or arrow keys, click to walk, or drag on a phone.'),
    h('div', { class: 'lab' },
      stage,
      h('div', { class: 'panel controls' },
        h('div', {}, h('h3', {}, 'Where the other players are'),
          seg([{ value: 'local', label: 'Bots on this device' }, { value: 'tabs', label: 'Another tab' }], mode, (v) => { mode = v; net?.dispose(); net = null; refreshLobby(); }),
          h('p', { class: 'muted', style: 'font-size:14px;margin:8px 0 0' }, 'For "Another tab", open this page twice: create a lobby in one and join with its code in the other.')),
        h('div', { class: 'row' }, h('button', { class: 'btn green', onclick: create }, 'Create lobby'), codeIn, h('button', { class: 'btn sky', onclick: join }, 'Join')),
        h('div', { class: 'panel wood' }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', {}, 'Lobby code'), rttOut), codeOut,
          h('div', { class: 'row', style: 'margin-top:6px' }, h('button', { class: 'btn small plain', onclick: () => net?.lobby && copyText(net.lobby.code) }, 'Copy code')),
          lobbyBox),
        h('div', {}, h('h3', {}, 'Bots and connection'),
          h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: addBot }, 'Add bot'), h('button', { class: 'btn small plain', onclick: removeBot }, 'Remove bot')),
          h('div', { style: 'margin-top:8px' }, seg([{ value: 'good', label: 'Good Wi-Fi' }, { value: 'phone', label: 'Phone data' }, { value: 'bad', label: 'Bad connection' }], 'good', (v) => { server.conditions = { ...(v === 'good' ? GOOD_LINK : v === 'phone' ? PHONE_LINK : BAD_LINK) }; }))),
        h('details', { open: true }, h('summary', {}, 'Quick chat'), chatBar),
        h('details', {}, h('summary', {}, 'Emotes'), emoteBar),
        h('div', {}, h('h3', {}, 'Shared world'), h('p', { class: 'muted', style: 'font-size:14px;margin:0 0 8px' }, 'Only one player can open the chest in the square. The server decides who was first.'), chestBtn),
      )),
  );
  lobbyBox.append(h('p', { style: 'margin:8px 0 4px' }, 'Players'), playersOut);
  refreshLobby();

  // ---------- Pixi world ----------
  const { app, dispose } = await mountPixi(stage, 0x9fd88a);
  const world = new Container();
  world.sortableChildren = true;
  app.stage.addChild(world);
  const ground = new Graphics();
  ground.rect(0, 0, WORLD.w, WORLD.h).fill(0x8fd07a);
  ground.roundRect(0, 470, WORLD.w, 120, 30).fill(0xd9b77c);
  ground.roundRect(820, 0, 140, WORLD.h, 30).fill(0xd9b77c);
  ground.circle(890, 530, 210).fill(0xcfc6b4);
  for (let i = 0; i < 160; i++) ground.ellipse((i * 211) % WORLD.w, (i * 137) % WORLD.h, 10, 4).fill({ color: 0x6fb85f, alpha: 0.6 });
  ground.rect(0, 0, WORLD.w, WORLD.h).stroke({ color: 0x1e4636, width: 8 });
  ground.zIndex = -1e6;
  world.addChild(ground);
  const props: [string, number, number, number][] = [['prop.fountain', 890, 640, 0.5], ['prop.market_stall', 620, 440, 0.6], ['prop.market_stall', 1160, 440, 0.6], ['prop.lamp_post', 760, 760, 0.5], ['prop.lamp_post', 1020, 760, 0.5], ['prop.barrel', 520, 450, 0.5], ['prop.crate', 1260, 450, 0.5], ['prop.bench', 700, 380, 0.5], ['prop.notice_board', 1060, 380, 0.5]];
  // Pines frame the town instead of filling it, leaving the paths and plaza open.
  const edge = (i: number): [number, number] => {
    const side = i % 4, k = Math.floor(i / 4);
    if (side === 0) return [60 + k * 230, 150 + (k % 2) * 60];
    if (side === 1) return [80 + k * 240, 1020 + (k % 2) * 50];
    if (side === 2) return [70 + (k % 2) * 70, 330 + k * 130];
    return [1720 - (k % 2) * 70, 330 + k * 130];
  };
  for (let i = 0; i < 28; i++) { const [x, y] = edge(i); if (x > 760 && x < 1020) continue; props.push([i % 3 ? 'prop.tree.pine.medium' : 'prop.tree.pine.full', x, y, 0.5]); }
  for (const [id, x, y, s] of props) { const sp = new Sprite(assets.texture(id)); const e = assets.entry(id)!; sp.anchor.set(e.anchor?.x ?? 0.5, e.anchor?.y ?? 1); sp.position.set(x, y); sp.scale.set(s); sp.zIndex = y; world.addChild(sp); }
  const chest = new Graphics();
  const drawChest = () => { chest.clear(); chest.roundRect(-34, -40, 68, 44, 8).fill(chestOpen ? 0x8a5a33 : 0xb5782f).stroke({ color: 0x4a2a12, width: 4 }); if (!chestOpen) chest.rect(-34, -26, 68, 6).fill(0xf2c14e); else chest.circle(0, -48, 12).fill(0xf2c14e); };
  chest.position.set(CHEST.x, CHEST.y); chest.zIndex = CHEST.y; world.addChild(chest);

  const avatars = new Map<string, Avatar>();
  const makeAvatar = (id: string, name: string, color: string): Avatar => {
    const view = new RigView(assets);
    const ring = new Graphics().ellipse(0, 0, 40, 12).stroke({ color: parseInt(color.slice(1), 16), width: 5, alpha: 0.9 });
    const label = new Text({ text: name, style: { fontFamily: 'Nunito', fontWeight: '900', fontSize: 22, fill: 0xffffff, stroke: { color: 0x2a1608, width: 5 } } });
    label.anchor.set(0.5, 1);
    const bubble = new Text({ text: '', style: { fontFamily: 'Nunito', fontWeight: '900', fontSize: 24, fill: 0x2a1608, stroke: { color: 0xffffff, width: 8 } } });
    bubble.anchor.set(0.5, 1);
    world.addChild(ring, view.root, label, bubble);
    const a: Avatar = { id, view, anim: new Animator('front'), label, bubble, bubbleT: 0, ring, x: 0, y: 0, dir: 'front', flip: false, color };
    avatars.set(id, a);
    return a;
  };
  makeAvatar('me', myInfo.name + ' (you)', myInfo.color);

  // ---------- input ----------
  const onKey = (e: KeyboardEvent) => { if (e.target instanceof HTMLInputElement) return; const k = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { e.preventDefault(); if (e.type === 'keydown') keys.add(k); else keys.delete(k); target = null; } if (e.type === 'keydown' && k === 'e') tryChest(); };
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);
  const toWorld = (cx: number, cy: number) => { const r = app.canvas.getBoundingClientRect(); return { x: (cx - r.left - world.x) / world.scale.x, y: (cy - r.top - world.y) / world.scale.y }; };
  app.canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') { target = toWorld(e.clientX, e.clientY); return; }
    Object.assign(joy, { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0, t0: performance.now() });
    app.canvas.setPointerCapture(e.pointerId);
  });
  app.canvas.addEventListener('pointermove', (e) => { if (joy.active && e.pointerId === joy.id) { joy.dx = e.clientX - joy.ox; joy.dy = e.clientY - joy.oy; } });
  const endJoy = (e: PointerEvent) => { if (!joy.active || e.pointerId !== joy.id) return; if (performance.now() - joy.t0 < 220 && Math.hypot(joy.dx, joy.dy) < 12) target = toWorld(e.clientX, e.clientY); joy.active = false; joy.dx = joy.dy = 0; };
  app.canvas.addEventListener('pointerup', endJoy); app.canvas.addEventListener('pointercancel', endJoy);
  const joyG = new Graphics(); app.stage.addChild(joyG);

  let pingT = 0;
  app.ticker.add((t) => {
    const dt = Math.min(0.05, t.deltaMS / 1000);
    // local movement
    let vx = 0, vy = 0;
    if (keys.has('a') || keys.has('arrowleft')) vx -= 1; if (keys.has('d') || keys.has('arrowright')) vx += 1;
    if (keys.has('w') || keys.has('arrowup')) vy -= 1; if (keys.has('s') || keys.has('arrowdown')) vy += 1;
    if (joy.active && Math.hypot(joy.dx, joy.dy) > 10) { const l = Math.hypot(joy.dx, joy.dy); vx = joy.dx / l * Math.min(1, l / 60); vy = joy.dy / l * Math.min(1, l / 60); target = null; }
    if (target) { const dx = target.x - me.x, dy = target.y - me.y, d = Math.hypot(dx, dy); if (d < 6) target = null; else { vx = dx / d; vy = dy / d; } }
    const l = Math.hypot(vx, vy); if (l > 1) { vx /= l; vy /= l; }
    const sp = SPEED * Math.min(1, Math.max(l, target ? 1 : 0));
    const ox = me.x, oy = me.y;
    me.x = clamp(me.x + vx * sp * dt, 30, WORLD.w - 30); me.y = clamp(me.y + vy * sp * dt, 60, WORLD.h - 20);
    const moved = Math.hypot(me.x - ox, me.y - oy);
    if (moved > 0.1) { if (Math.abs(vx) > Math.abs(vy)) { me.dir = 'side'; me.flip = vx < 0; } else me.dir = vy > 0 ? 'front' : 'back'; }
    me.anim = moved > 0.1 ? 'walk' : 'idle';
    net?.tick({ x: me.x, y: me.y, dir: me.dir, flip: me.flip, anim: me.anim });
    for (const b of bots) b.update(dt);
    if ((pingT -= dt) <= 0) { pingT = 1; net?.ping(); rttOut.textContent = net?.lobby ? `Ping ${Math.round(net.rtt)} ms` : 'Ping -'; }

    // sync avatars with lobby
    const L = net?.lobby;
    if (L) for (const p of L.players) if (p.id !== net!.me && !avatars.has(p.id)) makeAvatar(p.id, p.name, p.color);
    const m = avatars.get('me')!;
    Object.assign(m, { x: me.x, y: me.y, dir: me.dir, flip: me.flip });
    drive(m, me.anim, moved, dt);
    for (const [id, a] of avatars) {
      if (id === 'me') continue;
      const s = net?.sample(id);
      if (!s) continue;
      const d = Math.hypot(s.x - a.x, s.y - a.y);
      Object.assign(a, { x: s.x, y: s.y, dir: s.dir, flip: s.flip });
      drive(a, s.anim, d, dt);
    }
    drawChest();

    // camera
    const W = app.screen.width, H = app.screen.height;
    const zoom = clamp(Math.min(W, H) / 700, 0.42, 1);
    world.scale.set(zoom);
    world.position.set(clamp(W / 2 - me.x * zoom, W - WORLD.w * zoom, 0), clamp(H / 2 - me.y * zoom, H - WORLD.h * zoom, 0));
    joyG.clear();
    if (joy.active) { const r = app.canvas.getBoundingClientRect(); joyG.circle(joy.ox - r.left, joy.oy - r.top, 60).fill({ color: 0xffffff, alpha: 0.2 }).stroke({ color: 0xffffff, width: 3, alpha: 0.6 }); joyG.circle(joy.ox - r.left + clamp(joy.dx, -60, 60), joy.oy - r.top + clamp(joy.dy, -60, 60), 26).fill({ color: 0xffffff, alpha: 0.7 }); }
  });

  function drive(a: Avatar, animName: string, moved: number, dt: number) {
    a.anim.dir = a.dir;
    if (!a.anim.busy) a.anim.setBase(animName === 'walk' ? 'walk' : 'idle');
    const pose = a.anim.update(dt, moved / HUMANOID.proportions.scale);
    a.view.root.position.set(a.x, a.y);
    a.view.root.zIndex = a.y;
    a.view.render(solveRig(HUMANOID, { dir: a.dir, flip: a.flip, pose, equipment: { hat: 'equip.hat.tricorn', body: 'equip.body.waistcoat' }, hide: ['hair_front'] }));
    a.ring.position.set(a.x, a.y); a.ring.zIndex = a.y - 1;
    a.label.position.set(a.x, a.y - 238); a.label.zIndex = 1e6;
    a.bubbleT -= dt;
    a.bubble.visible = a.bubbleT > 0;
    a.bubble.position.set(a.x, a.y - 272); a.bubble.zIndex = 1e6 + 1;
  }

  return () => {
    window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey);
    bots.forEach((b) => b.net.dispose()); net?.dispose();
    for (const a of avatars.values()) a.view.destroy();
    dispose();
  };
}
