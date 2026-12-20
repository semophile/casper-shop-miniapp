// Загрузка и порядок фото в админке. Сжимаем на телефоне → отправляем по одной.
import { useRef, useState } from 'react';
import { call, type ImageRef } from '../../lib/api';
import { prepareUpload, primeImage } from '../../lib/images';
import { haptic } from '../../lib/tg';
import { Img, Seam, useToast } from '../../components/ui';
import { IconCross, IconLeft, IconPlus, IconRight } from '../../components/icons';

export type PhotoItem = ImageRef & { key: string; local?: string; busy?: boolean };

export const toItems = (refs: ImageRef[]): PhotoItem[] => refs.map((r, i) => ({ ...r, key: `${r.id ?? r.url}-${i}` }));

export default function PhotoManager({ items, onChange, max = 10 }: { items: PhotoItem[]; onChange: (fn: (prev: PhotoItem[]) => PhotoItem[]) => void; max?: number }) {
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const [, force] = useState(0);

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    haptic.tap();
    const list = [...files].filter((f) => f.type.startsWith('image/')).slice(0, Math.max(0, max - items.length));
    const pending = list.map((file) => ({ key: `up-${Math.random()}`, local: URL.createObjectURL(file), file }));
    onChange((prev) => [...prev, ...pending.map((p) => ({ key: p.key, local: p.local, busy: true }))]);
    for (const p of pending) {
      try {
        const { full, thumb } = await prepareUpload(p.file);
        const { id } = await call<{ id: number }>('admin', { action: 'upload', thumb: thumb.base64, full: full.base64, mime: full.mime, w: full.w, h: full.h });
        primeImage(id, thumb.blob, 'thumb');
        primeImage(id, full.blob, 'full');
        onChange((prev) => prev.map((x) => (x.key === p.key ? { key: p.key, id, w: full.w, h: full.h, local: p.local } : x)));
      } catch (e) {
        toast((e as Error).message || 'Фото не загрузилось', 'error');
        onChange((prev) => prev.filter((x) => x.key !== p.key));
      }
    }
    force((n) => n + 1);
  };

  const move = (i: number, d: number) => {
    haptic.select();
    onChange((prev) => {
      const a = [...prev];
      const j = i + d;
      if (j < 0 || j >= a.length) return a;
      [a[i], a[j]] = [a[j], a[i]];
      return a;
    });
  };

  return (
    <>
      <div className="photos">
        {items.map((it, i) => (
          <div key={it.key} className="photo-tile">
            {it.local ? <img src={it.local} alt="" /> : <Img image={it} alt="" />}
            {it.busy && <div className="photo-tile__busy"><span className="spinner" style={{ color: '#ece8e1' }} /></div>}
            {!it.busy && (
              <>
                <button className="photo-tile__x" aria-label="Убрать" onClick={() => { haptic.soft(); onChange((prev) => prev.filter((x) => x.key !== it.key)); }}>
                  <IconCross size={14} />
                </button>
                {items.length > 1 && (
                  <div className="photo-tile__bar">
                    {i > 0 && <button aria-label="Левее" onClick={() => move(i, -1)}><IconLeft size={14} /></button>}
                    {i < items.length - 1 && <button aria-label="Правее" onClick={() => move(i, 1)}><IconRight size={14} /></button>}
                  </div>
                )}
              </>
            )}
          </div>
        ))}
        {items.length < max && (
          <button className="photo-add" onClick={() => input.current?.click()}>
            <Seam radius={13} />
            <IconPlus size={22} />
            Фото
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/*" multiple={max > 1} hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
    </>
  );
}
