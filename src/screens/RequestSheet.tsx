// Заявка под заказ: фото + пожелания → уходит админам в бота.
import { useEffect, useRef, useState } from 'react';
import { call, type PublicSettings } from '../lib/api';
import { prepareRequestPhoto } from '../lib/images';
import { haptic, managerLink, openLink } from '../lib/tg';
import { BottomSheet, Seam } from '../components/ui';
import { IconChat, IconCross, IconPlus } from '../components/icons';

const MAX = 5;
type Pic = { key: string; file: File; url: string };

export default function RequestSheet({ open, onClose, settings }: { open: boolean; onClose: () => void; settings?: PublicSettings }) {
  const [text, setText] = useState('');
  const [pics, setPics] = useState<Pic[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // после закрытия успешной заявки — чистая форма
  useEffect(() => {
    if (open || !done) return;
    const t = setTimeout(() => { setDone(false); setText(''); setPics((p) => { p.forEach((x) => URL.revokeObjectURL(x.url)); return []; }); }, 500);
    return () => clearTimeout(t);
  }, [open, done]);

  const add = (files: FileList | null) => {
    if (!files?.length) return;
    haptic.tap();
    const room = MAX - pics.length;
    const next = [...files].filter((f) => f.type.startsWith('image/')).slice(0, room)
      .map((file) => ({ key: `${file.name}-${file.size}-${Math.random()}`, file, url: URL.createObjectURL(file) }));
    setPics((p) => [...p, ...next]);
    setError('');
  };

  const remove = (key: string) => {
    haptic.soft();
    setPics((p) => p.filter((x) => { if (x.key === key) URL.revokeObjectURL(x.url); return x.key !== key; }));
  };

  const send = async () => {
    if (busy) return;
    if (!text.trim() && !pics.length) { setError('Опишите вещь или приложите фото'); haptic.warning(); return; }
    setBusy(true); setError('');
    haptic.medium();
    try {
      setProgress('Готовим заявку…');
      const { id } = await call<{ id: number }>('request', { action: 'create', text, photos: pics.length });
      for (let i = 0; i < pics.length; i++) {
        setProgress(`Загружаем фото ${i + 1} из ${pics.length}…`);
        const enc = await prepareRequestPhoto(pics[i].file);
        await call('request', { action: 'photo', id, data: enc.base64, mime: enc.mime });
      }
      setProgress('Отправляем менеджеру…');
      await call('request', { action: 'send', id });
      haptic.success();
      setDone(true);
    } catch (e) {
      haptic.error();
      setError((e as Error).message || 'Не получилось отправить. Попробуйте ещё раз.');
    } finally {
      setBusy(false); setProgress('');
    }
  };

  return (
    <BottomSheet
      open={open} onClose={onClose} title={done ? undefined : 'Заявка под заказ'}
      headExtra={<button className="icon-btn" aria-label="Закрыть" onClick={() => { haptic.tap(); onClose(); }}><IconCross size={18} /></button>}
    >
      {done ? (
        <div className="done">
          <svg width="96" height="96" viewBox="0 0 96 96" fill="none" aria-hidden="true">
            <circle className="done__ring" cx="48" cy="48" r="44" stroke="#cdb9a5" strokeOpacity=".6" strokeWidth="2" strokeLinecap="round" />
            <path className="done__check" d="M30 49l12 12 25-26" stroke="#ece8e1" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="done__title">Заявка отправлена</div>
          <p className="done__text">Менеджер посмотрит и напишет вам в Telegram — обычно в течение дня.</p>
          <button className="btn btn--primary btn--block" onClick={() => { haptic.tap(); onClose(); }}>Готово</button>
          {settings?.managerUsername && (
            <button className="btn btn--ghost btn--block" onClick={() => { haptic.tap(); openLink(managerLink(settings.managerUsername)); }}>
              <IconChat size={20} /> Написать менеджеру
            </button>
          )}
        </div>
      ) : (
        <>
          <label className="field" style={{ marginTop: 4 }}>
            <span className="field__label">Фото вещи — скрин, картинка из интернета или своё фото</span>
          </label>
          <div className="photos">
            {pics.map((p) => (
              <div key={p.key} className="photo-tile">
                <img src={p.url} alt="" />
                {!busy && <button className="photo-tile__x" aria-label="Убрать фото" onClick={() => remove(p.key)}><IconCross size={14} /></button>}
              </div>
            ))}
            {pics.length < MAX && (
              <button className="photo-add" onClick={() => fileRef.current?.click()} disabled={busy}>
                <Seam radius={13} />
                <IconPlus size={22} />
                Добавить
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />

          <label className="field">
            <span className="field__label">Что ищем?</span>
            <textarea
              className="textarea" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000}
              placeholder="Бренд, модель, размер, цвет, бюджет — всё, что важно"
            />
          </label>

          <div style={{ marginTop: 20 }}>
            <button className="btn btn--primary btn--block" onClick={send} disabled={busy}>
              {busy ? <span className="spinner" /> : null} {busy ? 'Отправляем' : 'Отправить заявку'}
            </button>
            {progress && <div className="progress">{progress}</div>}
            {error && <div className="form-error" role="alert">{error}</div>}
          </div>
        </>
      )}
    </BottomSheet>
  );
}

export function TermsSheet({ open, onClose, text }: { open: boolean; onClose: () => void; text: string }) {
  return (
    <BottomSheet
      open={open} onClose={onClose} title="Условия работы"
      headExtra={<button className="icon-btn" aria-label="Закрыть" onClick={() => { haptic.tap(); onClose(); }}><IconCross size={18} /></button>}
    >
      <div className="terms">{text}</div>
    </BottomSheet>
  );
}
