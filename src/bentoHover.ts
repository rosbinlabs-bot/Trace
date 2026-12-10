// Mouse-reactive hover for every bento card (S.Card carries the `bento` class). One document-level listener
// instead of one per card: it writes the pointer position into --mx/--my (the CSS draws a soft spotlight
// that follows the cursor), and on SMALL cards (KPI tiles etc.) also gives a gentle 3D tilt + lift.
// Large panels, tables and anything with a modal/fixed child inside only get the spotlight, because a
// transform on a parent would re-anchor `position: fixed` children. Mouse only; skipped for touch screens
// and for people who asked their device to reduce motion.
export function initBentoHover() {
  if (typeof window === 'undefined' || !window.matchMedia) return;
  if (window.matchMedia('(hover: none)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let cur: HTMLElement | null = null;
  let tilt = false;
  let raf = 0;
  let px = 0, py = 0;

  const clear = (el: HTMLElement) => {
    el.classList.remove('bento-live', 'bento-tilt');
    el.style.removeProperty('--mx'); el.style.removeProperty('--my');
    el.style.removeProperty('transform');
  };
  const enter = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    tilt = r.width <= 460 && r.height <= 300 && !el.querySelector('.fixed, [role="dialog"], dialog, select, textarea');
    el.classList.add('bento-live');
    if (tilt) el.classList.add('bento-tilt');
  };

  document.addEventListener('pointermove', (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const t = (e.target as Element | null)?.closest?.('.bento') as HTMLElement | null;
    if (cur && cur !== t) { clear(cur); cur = null; }
    if (!t) return;
    if (cur !== t) { cur = t; enter(t); }
    px = e.clientX; py = e.clientY;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (!cur) return;
      const r = cur.getBoundingClientRect();
      const x = px - r.left, y = py - r.top;
      cur.style.setProperty('--mx', `${x}px`);
      cur.style.setProperty('--my', `${y}px`);
      if (tilt) {
        const ry = (x / r.width - 0.5) * 6;   // degrees, max +-3
        const rx = -(y / r.height - 0.5) * 6;
        cur.style.transform = `perspective(800px) translateY(-3px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      }
    });
  }, { passive: true });

  // Pointer left the window entirely.
  document.addEventListener('mouseout', (e: MouseEvent) => {
    if (!e.relatedTarget && cur) { clear(cur); cur = null; }
  });
}
