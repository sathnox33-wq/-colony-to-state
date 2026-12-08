import './ui/tokens.css';
import './ui/base.css';
import { h } from './ui/dom';
import { ICON, LOGO } from './ui/icons';
import { startRouter, type Route } from './app/router';
import { assets, prefs } from './app/services';
import { homeView } from './views/home';
import { studyView } from './views/study';
import { rigLabView } from './views/rigLab';
import { assetLabView } from './views/assetLab';
import { netLabView } from './views/netLab';
import { townView } from './views/town';
import { designView } from './views/design';
import { savesView } from './views/saves';
import { moreView } from './views/more';

prefs.load();

const routes: Route[] = [
  { id: 'home', label: 'Home', icon: ICON.home, mobile: true, mount: homeView },
  { id: 'town', label: 'Port Liberty', icon: ICON.town, mobile: true, mount: townView },
  { id: 'study', label: 'Test Prep', icon: ICON.book, mobile: true, mount: studyView },
  { id: 'rig', label: 'Rig Lab', icon: ICON.person, mobile: true, mount: rigLabView },
  { id: 'multiplayer', label: 'Multiplayer', icon: ICON.people, mount: netLabView },
  { id: 'assets', label: 'Asset Lab', icon: ICON.box, mount: assetLabView },
  { id: 'design', label: 'Design', icon: ICON.palette, mount: designView },
  { id: 'saves', label: 'Saves', icon: ICON.save, mount: savesView },
  { id: 'more', label: 'More', icon: ICON.more, mobile: true, mount: moreView },
];

const navLink = (r: Route, withIcon: boolean) => h('a', { href: `#${r.id}`, 'data-route': r.id, html: withIcon ? `${r.icon}<span>${r.label}</span>` : r.label });
const outlet = h('main', { class: 'view', id: 'main' });
const app = h('div', { class: 'app' },
  h('header', { class: 'topbar' }, h('div', { class: 'topbar-in' },
    h('a', { class: 'logo', href: '#home', html: `${LOGO}<span>Colony to State</span>` }),
    h('nav', { class: 'nav', 'aria-label': 'Main' }, ...routes.filter((r) => r.id !== 'more').map((r) => navLink(r, false))))),
  outlet,
  h('nav', { class: 'bottomnav', 'aria-label': 'Main' }, ...routes.filter((r) => r.mobile).map((r) => navLink(r, true))),
);
document.getElementById('app')!.replaceWith(app);

assets.init().finally(() =>
  startRouter(routes, outlet, (id) => {
    for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-route]')) {
      const on = a.dataset.route === id || (id !== 'home' && a.dataset.route === 'more' && !routes.find((r) => r.id === id)?.mobile);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
  }),
);
