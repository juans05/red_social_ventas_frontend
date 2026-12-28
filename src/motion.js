// Entrada animada (GSAP) de lo que va apareciendo: tarjetas en cascada y mensajes de chat.
import { gsap } from 'gsap';

const TARGETS = '.grid > *, .bubbles > *, .inbox-row, .inbox-msgs > p, .lines > p, main .card';

/** Observa `root` y anima cada elemento una sola vez. Devuelve cómo apagarlo. */
export function animate(root) {
  const mm = gsap.matchMedia();
  // Quien pidió menos movimiento en su equipo no ve ninguna animación.
  mm.add('(prefers-reduced-motion: no-preference)', () => {
    const seen = new WeakSet(); // al reordenarse la lista de chats no se repite
    const enter = () => {
      const fresh = [...root.querySelectorAll(TARGETS)].filter((el) => !seen.has(el)
        && !el.closest('[role=status]') // los esqueletos de carga no
        && !el.parentElement.closest(TARGETS)); // ni lo que ya entra con su tarjeta
      fresh.forEach((el) => seen.add(el));
      if (fresh.length) gsap.from(fresh, { y: 16, opacity: 0, duration: 0.4, ease: 'power2.out', stagger: { amount: Math.min(0.35, fresh.length * 0.05) }, clearProps: 'transform,opacity' });
    };
    // El observador corre antes de pintar, así no hay parpadeo.
    const watch = new MutationObserver(enter);
    watch.observe(root, { childList: true, subtree: true });
    enter();
    return () => watch.disconnect();
  });
  return () => mm.revert();
}
