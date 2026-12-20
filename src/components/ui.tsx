// Мелкие общие компоненты: картинка с проявлением, тост, шторка, шов.
import {
  createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type ImgHTMLAttributes,
} from 'react';
import { useImage } from '../lib/images';
import type { ImageRef } from '../lib/api';
import { haptic } from '../lib/tg';

// ---------- картинка ----------

export function Img({ image, size = 'thumb', className = '', shimmer = true, ...rest }:
  { image: ImageRef | null | undefined; size?: 'thumb' | 'full'; shimmer?: boolean } & Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'>) {
  const src = useImage(image, size);
  const [loadedSrc, setLoadedSrc] = useState('');
  // миниатюра уже была показана — большую не «моргаем», просто подменяем
  const loaded = !!src && (loadedSrc === src || loadedSrc !== '');
  return (
    <>
      {shimmer && !loaded && <span className="shimmer" aria-hidden="true" />}
      {src && (
        <img
          {...rest}
          src={src}
          className={`img-fade ${className}`}
          data-loaded={loaded}
          onLoad={() => setLoadedSrc(src)}
          decoding="async"
          draggable={false}
        />
      )}
    </>
  );
}

// ---------- появление/исчезновение с анимацией ----------

export type Phase = 'enter' | 'open' | 'exit';

export function usePresence(open: boolean, exitMs: number) {
  const [mounted, setMounted] = useState(open);
  const [phase, setPhase] = useState<Phase>(open ? 'enter' : 'exit');
  useEffect(() => {
    if (open) {
      setMounted(true);
      setPhase('enter');
      return;
    }
    setPhase('exit');
    const t = setTimeout(() => setMounted(false), exitMs);
    return () => clearTimeout(t);
  }, [open, exitMs]);
  return { mounted, phase };
}

// ---------- тост ----------

type ToastT = { id: number; text: string; kind: 'ok' | 'error' };
const ToastCtx = createContext<(text: string, kind?: 'ok' | 'error') => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastT | null>(null);
  const show = useCallback((text: string, kind: 'ok' | 'error' = 'ok') => {
    setToast({ id: Date.now(), text, kind });
    if (kind === 'error') haptic.error(); else haptic.success();
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2700);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {toast && <div key={toast.id} className={`toast ${toast.kind === 'error' ? 'toast--error' : ''}`} role="status">{toast.text}</div>}
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

// ---------- шов (пунктир-стежок по контуру) ----------

export function Seam({ radius = 18, className = 'seam' }: { radius?: number; className?: string }) {
  return (
    <svg className={className} aria-hidden="true">
      <rect x="0" y="0" width="100%" height="100%" rx={radius} ry={radius} />
    </svg>
  );
}

// ---------- нижняя шторка ----------

export function BottomSheet({ open, onClose, title, children, headExtra }:
  { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; headExtra?: ReactNode }) {
  const { mounted, phase } = usePresence(open, 460);
  const [shown, setShown] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y0: number; dy: number } | null>(null);

  useEffect(() => {
    if (!mounted) { setShown(false); return; }
    // следующий кадр — чтобы сработал переход transform
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(phase !== 'exit')));
    return () => cancelAnimationFrame(r);
  }, [mounted, phase]);

  if (!mounted) return null;

  const onDown = (e: React.PointerEvent) => {
    if ((e.target as Element).closest('button, a, input, textarea')) return;
    drag.current = { y0: e.clientY, dy: 0 };
    (e.target as Element).setPointerCapture?.(e.pointerId);
    rootRef.current?.setAttribute('data-dragging', 'true');
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dy = Math.max(0, e.clientY - drag.current.y0);
    drag.current.dy = dy;
    rootRef.current?.style.setProperty('--drag', `${dy}px`);
  };
  const onUp = () => {
    if (!drag.current) return;
    const { dy } = drag.current;
    drag.current = null;
    rootRef.current?.removeAttribute('data-dragging');
    rootRef.current?.style.setProperty('--drag', '0px');
    if (dy > 110) { haptic.soft(); onClose(); }
  };

  return (
    <div ref={rootRef} className="sheet-root" data-phase={shown ? 'open' : 'closed'}>
      <div className="sheet-dim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true">
        <div className="sheet__grab" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
        {title && (
          <div className="sheet__head" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            <h2 className="sheet__title">{title}</h2>
            {headExtra}
          </div>
        )}
        <div className="sheet__body">{children}</div>
      </div>
    </div>
  );
}
