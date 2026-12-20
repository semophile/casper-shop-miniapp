// Карточка товара: фото выезжает снизу, щипок — приблизить (отпускаешь — пружинит назад),
// «Купить» открывает личку менеджера с готовым текстом и ссылкой на пост.
import { useEffect, useRef, useState } from 'react';
import { fillTemplate, rub, type Product, type PublicSettings } from '../lib/api';
import { haptic, managerLink, openLink } from '../lib/tg';
import { peekImage, prefetchFull } from '../lib/images';
import { scrollBus } from '../lib/store';
import { Img, type Phase } from '../components/ui';
import { IconChat, IconCross, IconExternal, IconPinch } from '../components/icons';

// ---------- щипок для приближения ----------

function attachPinchZoom(track: HTMLElement, getImg: () => HTMLImageElement | null) {
  let layer: HTMLDivElement | null = null;
  let clone: HTMLImageElement | null = null;
  let dim: HTMLDivElement | null = null;
  let src: HTMLImageElement | null = null;
  let rect: DOMRect | null = null;
  let d0 = 0, m0x = 0, m0y = 0;
  let s = 1, tx = 0, ty = 0;
  let raf = 0;
  let active = false;

  const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const mid = (t: TouchList) => [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2];

  const apply = () => {
    if (!clone || !dim) return;
    clone.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${s})`;
    dim.style.opacity = String(Math.min(0.88, Math.max(0, (s - 1) * 0.7)));
  };

  const cleanup = () => {
    cancelAnimationFrame(raf);
    layer?.remove();
    layer = clone = dim = null;
    if (src) src.style.visibility = '';
    src = null;
    track.style.overflowX = '';
    active = false;
  };

  const springBack = () => {
    // пружина к исходному положению — лёгкий перелёт и успокоение
    let vs = 0, vx = 0, vy = 0;
    let last = performance.now();
    const K = 320, C = 22; // лёгкий перелёт — «пружинит»
    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      vs += (-(s - 1) * K - vs * C) * dt; s += vs * dt;
      vx += (-tx * K - vx * C) * dt; tx += vx * dt;
      vy += (-ty * K - vy * C) * dt; ty += vy * dt;
      apply();
      if (Math.abs(s - 1) < 0.002 && Math.abs(tx) < 0.4 && Math.abs(ty) < 0.4 && Math.abs(vs) < 0.02) {
        cleanup();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };

  const onStart = (e: TouchEvent) => {
    if (e.touches.length !== 2) return;
    if (active) { cancelAnimationFrame(raf); } // подхватили во время пружины
    const img = active && src ? src : getImg();
    if (!img || !img.currentSrc) return;
    e.preventDefault();
    if (!active) {
      active = true;
      src = img;
      rect = img.getBoundingClientRect();
      track.style.overflowX = 'hidden';
      layer = document.createElement('div');
      layer.className = 'zoom-layer';
      dim = document.createElement('div');
      dim.className = 'zoom-layer__dim';
      clone = document.createElement('img');
      clone.src = img.currentSrc;
      Object.assign(clone.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
      layer.append(dim, clone);
      document.body.append(layer);
      img.style.visibility = 'hidden';
      s = 1; tx = 0; ty = 0;
      haptic.soft();
    }
    // продолжение с текущего масштаба
    d0 = dist(e.touches) / s;
    const [mx, my] = mid(e.touches);
    m0x = (mx - rect!.left - tx) / s + rect!.left;
    m0y = (my - rect!.top - ty) / s + rect!.top;
  };

  const onMove = (e: TouchEvent) => {
    if (!active || e.touches.length < 2 || !rect) return;
    e.preventDefault();
    let k = dist(e.touches) / d0;
    if (k < 1) k = 1 - (1 - k) * 0.35; // резиновое сопротивление при уменьшении
    s = Math.min(4, k);
    const [mx, my] = mid(e.touches);
    tx = mx - rect.left - (m0x - rect.left) * s;
    ty = my - rect.top - (m0y - rect.top) * s;
    apply();
  };

  const onEnd = (e: TouchEvent) => {
    if (!active || e.touches.length >= 2) return;
    haptic.tap();
    springBack();
  };

  track.addEventListener('touchstart', onStart, { passive: false });
  track.addEventListener('touchmove', onMove, { passive: false });
  track.addEventListener('touchend', onEnd);
  track.addEventListener('touchcancel', onEnd);
  return () => {
    track.removeEventListener('touchstart', onStart);
    track.removeEventListener('touchmove', onMove);
    track.removeEventListener('touchend', onEnd);
    track.removeEventListener('touchcancel', onEnd);
    cleanup();
  };
}

function Gallery({ p }: { p: Product }) {
  const track = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);
  const images = p.images.length ? p.images : [null];

  useEffect(() => { p.images.forEach((im) => prefetchFull(im ?? undefined)); }, [p]);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    return attachPinchZoom(el, () => {
      const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
      return el.querySelectorAll<HTMLImageElement>('.gallery__slide img')[i] || null;
    });
  }, []);

  const onScroll = () => {
    const el = track.current!;
    const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
    if (i !== idx) { setIdx(i); haptic.select(); }
  };

  return (
    <>
      <div className="gallery-wrap">
      <div className="gallery">
        <div className="gallery__track" ref={track} onScroll={onScroll}>
          {images.map((im, i) => (
            <div className="gallery__slide" key={im?.id ?? im?.url ?? i}>
              <Img image={im} size="full" alt={`${p.title} — фото ${i + 1}`} shimmer={!peekImage(im, 'thumb')} />
            </div>
          ))}
        </div>
        <span className="gallery__hint"><IconPinch size={14} /> щипок — приблизить</span>
      </div>
      {/* лапы персонажа держат фото за нижние углы; касания проходят сквозь них */}
      <img className="paw paw--left" src="/img/paw-left.webp" alt="" aria-hidden="true" draggable={false} />
      <img className="paw paw--right" src="/img/paw-right.webp" alt="" aria-hidden="true" draggable={false} />
      </div>
      {images.length > 1 && (
        <div className="gallery__dots" aria-hidden="true">
          {images.map((_, i) => <span key={i} className="gallery__dot" aria-current={i === idx} />)}
        </div>
      )}
    </>
  );
}

export default function ProductSheet({ product: p, phase, settings, onClose, onCustom }: {
  product: Product;
  phase: Phase;
  settings: PublicSettings;
  onClose: () => void;
  onCustom: () => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { scrollBus.report(`product-${p.id}`, 0); }, [p.id]);

  const buy = () => {
    haptic.medium();
    const text = fillTemplate(settings.buyTemplate, {
      товар: p.title, размер: p.size, цена: p.price ? rub(p.price) : '', ссылка: p.postUrl, бренд: p.brand,
    });
    openLink(managerLink(settings.managerUsername, text));
  };

  let d = 0;
  return (
    <div
      className="pd" ref={scroller} data-phase={phase} role="dialog" aria-modal="true" aria-label={p.title}
      onScroll={(e) => scrollBus.report(`product-${p.id}`, e.currentTarget.scrollTop)}
    >
      <button className="icon-btn pd__close" aria-label="Закрыть" onClick={() => { haptic.tap(); onClose(); }}>
        <IconCross size={20} />
      </button>

      <div className="pd__stage">
        <Gallery p={p} />
      </div>

      <div className="pd__info">
        {p.brand && <div className="pd__brand" style={{ ['--d' as string]: d++ }}>{p.brand}</div>}
        <h1 className="pd__title" style={{ ['--d' as string]: d++ }}>{p.title}</h1>
        <div className="pd__price" style={{ ['--d' as string]: d++ }}>
          {rub(p.price)}
          {p.status === 'reserved' && <span className="pd__status">забронировано</span>}
          {p.status === 'sold' && <span className="pd__status">продано</span>}
          {p.status === 'active' && p.badge && <span className="pd__status">{p.badge}</span>}
        </div>
        {(p.size || p.condition) && (
          <div className="facts" style={{ ['--d' as string]: d++ }}>
            {p.size && <div className="fact"><div className="fact__k">Размер</div><div className="fact__v">{p.size}</div></div>}
            {p.condition && <div className="fact"><div className="fact__k">Состояние</div><div className="fact__v">{p.condition}</div></div>}
          </div>
        )}
        {p.description && <p className="pd__desc" style={{ ['--d' as string]: d++ }}>{p.description}</p>}
        {p.postUrl && (
          <button className="pd__post" style={{ ['--d' as string]: d++ }} onClick={() => { haptic.tap(); openLink(p.postUrl); }}>
            <IconExternal size={18} /> Пост в канале
          </button>
        )}
      </div>

      <div className="buybar">
        {p.status === 'sold' ? (
          <>
            <button className="btn btn--ghost btn--block" onClick={() => { haptic.medium(); onCustom(); }}>Привезти такую же под заказ</button>
            <div className="buybar__note">Эту вещь уже купили</div>
          </>
        ) : (
          <>
            <button className="btn btn--primary btn--block" onClick={buy}>
              <IconChat size={20} /> {p.status === 'reserved' ? 'Спросить про бронь' : 'Купить'}
            </button>
            <div className="buybar__note">Откроется чат с менеджером, текст уже готов</div>
          </>
        )}
      </div>
    </div>
  );
}
