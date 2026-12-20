// Фон: парящие сигареты с живым дымом и булавки. Фиксированный холст позади интерфейса;
// касания свободного места (не кнопок и не карточек) толкают предметы и дым.
import { useEffect, useRef } from 'react';
import { PARALLAX_CONFIG, type ParallaxConfig } from './config';
import { ParallaxEngine } from './engine';
import { scrollBus } from '../../lib/store';
import { haptic, onTelegramEvent } from '../../lib/tg';

// касание этих элементов — это работа с интерфейсом, а не игра с фоном
const INTERACTIVE = 'button, a, input, textarea, select, label, .sheet, .admin, .tabbar, .sort__menu, .gallery';

function detectLowPower(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const m = navigator.userAgent.match(/Telegram-Android\/[^(]*\([^)]*;\s*(LOW|AVERAGE|HIGH)\)/i);
  if (m) return m[1].toUpperCase() === 'LOW';
  return (nav.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory || 8) <= 3;
}

export default function CasperParallaxBackground({ config = PARALLAX_CONFIG }: { config?: ParallaxConfig }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let engine: ParallaxEngine;
    try {
      engine = new ParallaxEngine(canvas, config, scrollBus, {
        lowPower: detectLowPower(), reducedMotion: reduced, onHit: () => haptic.soft(),
      });
    } catch {
      return; // декор не должен ломать магазин
    }
    if (import.meta.env.DEV) (window as unknown as { __px: ParallaxEngine }).__px = engine; // для отладки
    const size = () => engine.resize(window.innerWidth, window.innerHeight);
    size();
    engine.load().then(() => engine.start());

    // ---- касания ----
    const ignored = new Set<number>();
    const free = (t: EventTarget | null) => !(t instanceof Element && t.closest(INTERACTIVE));
    const onTouchStart = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (!free(t.target)) { ignored.add(t.identifier); continue; }
        engine.pointer(`t${t.identifier}`, t.clientX, t.clientY, 'down');
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (!ignored.has(t.identifier)) engine.pointer(`t${t.identifier}`, t.clientX, t.clientY, 'move');
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        ignored.delete(t.identifier);
        engine.pointer(`t${t.identifier}`, t.clientX, t.clientY, 'up');
      }
    };
    // мышь (Telegram Desktop): реагируем на движение по свободному месту
    let mouseIn = false;
    const onMouseMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (!free(e.target)) { if (mouseIn) { engine.pointer('m', e.clientX, e.clientY, 'up'); mouseIn = false; } return; }
      engine.pointer('m', e.clientX, e.clientY, mouseIn ? 'move' : 'down');
      mouseIn = true;
    };
    const onMouseLeave = () => { engine.pointer('m', 0, 0, 'up'); mouseIn = false; };

    const opt = { passive: true, capture: true } as const;
    window.addEventListener('touchstart', onTouchStart, opt);
    window.addEventListener('touchmove', onTouchMove, opt);
    window.addEventListener('touchend', onTouchEnd, opt);
    window.addEventListener('touchcancel', onTouchEnd, opt);
    window.addEventListener('pointermove', onMouseMove, opt);
    document.documentElement.addEventListener('pointerleave', onMouseLeave);

    const vis = () => engine.setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('resize', size);
    const offA = onTelegramEvent('activated', () => engine.setVisible(true));
    const offD = onTelegramEvent('deactivated', () => engine.setVisible(false));
    const offV = onTelegramEvent('viewportChanged', size);
    return () => {
      window.removeEventListener('touchstart', onTouchStart, opt);
      window.removeEventListener('touchmove', onTouchMove, opt);
      window.removeEventListener('touchend', onTouchEnd, opt);
      window.removeEventListener('touchcancel', onTouchEnd, opt);
      window.removeEventListener('pointermove', onMouseMove, opt);
      document.documentElement.removeEventListener('pointerleave', onMouseLeave);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('resize', size);
      offA(); offD(); offV();
      engine.destroy();
    };
  }, [config]);

  return <canvas ref={ref} className="parallax-bg" aria-hidden="true" />;
}
