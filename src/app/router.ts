export type Unmount = void | (() => void);
export interface Route { id: string; label: string; icon: string; mobile?: boolean; mount(el: HTMLElement): Unmount | Promise<Unmount> }

/**
 * Hash router. The artifact viewer only passes plain #names, so routes are single words.
 */
export function startRouter(routes: Route[], outlet: HTMLElement, onChange: (id: string) => void) {
  let unmount: Unmount = undefined;
  let token = 0;
  const go = async () => {
    const id = location.hash.slice(1) || routes[0]!.id;
    const route = routes.find((r) => r.id === id) ?? routes[0]!;
    const my = ++token;
    if (typeof unmount === 'function') unmount();
    unmount = undefined;
    outlet.replaceChildren();
    onChange(route.id);
    document.title = route.id === routes[0]!.id ? 'Colony to State' : `${route.label} · Colony to State`;
    const u = await route.mount(outlet);
    if (my !== token) { if (typeof u === 'function') u(); return; }
    unmount = u;
    window.scrollTo({ top: 0 });
  };
  window.addEventListener('hashchange', go);
  go();
}
