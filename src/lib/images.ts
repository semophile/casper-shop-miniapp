// Картинки из базы: пакетная загрузка, кэш в памяти и в IndexedDB (навсегда —
// картинка с данным id не меняется). Плюс сжатие фото перед отправкой.
import { useEffect, useState } from 'react';
import { call, type ImageRef } from './api';

type Size = 'thumb' | 'full';

const memory = new Map<string, string>();               // key -> objectURL
const inflight = new Map<string, Promise<string>>();
const waiters = new Map<string, Array<(url: string) => void>>();
let queue: number[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

// ---------- IndexedDB ----------

let dbp: Promise<IDBDatabase | null> | null = null;
function idb(): Promise<IDBDatabase | null> {
  if (!dbp) {
    dbp = new Promise((resolve) => {
      try {
        const req = indexedDB.open('casper-img', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('img');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch { resolve(null); }
    });
  }
  return dbp;
}

async function idbGet(key: string): Promise<Blob | null> {
  const db = await idb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const r = db.transaction('img').objectStore('img').get(key);
      r.onsuccess = () => {
        const v = r.result as { buf: ArrayBuffer; mime: string } | undefined;
        resolve(v ? new Blob([v.buf], { type: v.mime }) : null);
      };
      r.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

async function idbPut(key: string, blob: Blob) {
  const db = await idb();
  if (!db) return;
  try {
    const buf = await blob.arrayBuffer(); // ArrayBuffer надёжнее Blob в WebView на iOS
    db.transaction('img', 'readwrite').objectStore('img').put({ buf, mime: blob.type }, key);
  } catch { /* место кончилось — просто без кэша */ }
}

function b64ToBlob(data: string, mime: string): Blob {
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

// ---------- загрузка ----------

function flushThumbs() {
  timer = null;
  const ids = [...new Set(queue)];
  queue = [];
  for (let i = 0; i < ids.length; i += 12) {
    const chunk = ids.slice(i, i + 12);
    call<{ items: { id: number; mime: string; data: string }[] }>('img', { ids: chunk, size: 'thumb' })
      .then(({ items }) => {
        for (const it of items) resolveKey(`${it.id}:thumb`, b64ToBlob(it.data, it.mime));
        for (const id of chunk) if (!items.some((x) => x.id === id)) rejectKey(`${id}:thumb`);
      })
      .catch(() => chunk.forEach((id) => rejectKey(`${id}:thumb`)));
  }
}

function resolveKey(key: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  memory.set(key, url);
  idbPut(key, blob);
  waiters.get(key)?.forEach((fn) => fn(url));
  waiters.delete(key);
}

function rejectKey(key: string) {
  waiters.get(key)?.forEach((fn) => fn(''));
  waiters.delete(key);
  inflight.delete(key);
}

export function loadImage(id: number, size: Size): Promise<string> {
  const key = `${id}:${size}`;
  const have = memory.get(key);
  if (have) return Promise.resolve(have);
  const pending = inflight.get(key);
  if (pending) return pending;

  const p = (async () => {
    const cached = await idbGet(key);
    if (cached) {
      const url = URL.createObjectURL(cached);
      memory.set(key, url);
      return url;
    }
    if (size === 'full') {
      try {
        const { items } = await call<{ items: { id: number; mime: string; data: string }[] }>('img', { ids: [id], size: 'full' });
        if (!items[0]) return '';
        const blob = b64ToBlob(items[0].data, items[0].mime);
        const url = URL.createObjectURL(blob);
        memory.set(key, url);
        idbPut(key, blob);
        return url;
      } catch { inflight.delete(key); return ''; }
    }
    return new Promise<string>((resolve) => {
      if (!waiters.has(key)) waiters.set(key, []);
      waiters.get(key)!.push(resolve);
      queue.push(id);
      if (!timer) timer = setTimeout(flushThumbs, 24);
    });
  })();
  inflight.set(key, p);
  return p;
}

export function peekImage(ref: ImageRef | null | undefined, size: Size): string {
  if (!ref) return '';
  if (ref.url) return ref.url;
  if (!ref.id) return '';
  return memory.get(`${ref.id}:${size}`) || (size === 'full' ? memory.get(`${ref.id}:thumb`) || '' : '');
}

/** src картинки; для full сразу показывает миниатюру, пока грузится большая. */
export function useImage(ref: ImageRef | null | undefined, size: Size = 'thumb', enabled = true): string {
  const [src, setSrc] = useState(() => peekImage(ref, size));
  const id = ref?.id;
  const url = ref?.url;
  useEffect(() => {
    if (url) { setSrc(url); return; }
    if (!id) { setSrc(''); return; }
    setSrc(peekImage({ id }, size));
    if (!enabled) return;
    let alive = true;
    const go = async () => {
      if (size === 'full') {
        const t = await loadImage(id, 'thumb');
        if (alive && t && !memory.get(`${id}:full`)) setSrc((s) => s || t);
      }
      const s = await loadImage(id, size);
      if (!alive || !s) return;
      // раскодируем заранее, вне экрана: подмена миниатюры на большое фото без рывка
      if (size === 'full') {
        const im = new Image();
        im.src = s;
        try { await im.decode(); } catch { /* покажем как есть */ }
      }
      if (alive) setSrc(s);
    };
    go();
    return () => { alive = false; };
  }, [id, url, size, enabled]);
  return src;
}

export function prefetchFull(ref: ImageRef | undefined) {
  if (ref?.id) loadImage(ref.id, 'full');
  else if (ref?.url) { const i = new Image(); i.src = ref.url; }
}

// ---------- сжатие перед загрузкой ----------

function canvasToBlob(c: HTMLCanvasElement, type: string, q: number): Promise<Blob | null> {
  return new Promise((r) => c.toBlob((b) => r(b), type, q));
}

async function decodeFile(file: File): Promise<HTMLImageElement | ImageBitmap> {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions); } catch { /* ниже — запасной путь */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

export interface Encoded { blob: Blob; base64: string; mime: string; w: number; h: number }

export async function encodeImage(src: HTMLImageElement | ImageBitmap, maxSide: number, quality: number, preferWebp = true): Promise<Encoded> {
  const sw = 'naturalWidth' in src ? src.naturalWidth : src.width;
  const sh = 'naturalHeight' in src ? src.naturalHeight : src.height;
  const k = Math.min(1, maxSide / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * k));
  const h = Math.max(1, Math.round(sh * k));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, w, h);
  let blob = preferWebp ? await canvasToBlob(c, 'image/webp', quality) : null;
  if (!blob || blob.type !== 'image/webp') blob = await canvasToBlob(c, 'image/jpeg', quality);
  if (!blob) throw new Error('Не удалось обработать фото');
  const base64 = await new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(',')[1] || '');
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob!);
  });
  return { blob, base64, mime: blob.type, w, h };
}

export async function prepareUpload(file: File) {
  const src = await decodeFile(file);
  const full = await encodeImage(src, 1600, 0.84);
  const thumb = await encodeImage(src, 720, 0.8);
  if ('close' in src) src.close();
  return { full, thumb };
}

export async function prepareRequestPhoto(file: File) {
  const src = await decodeFile(file);
  const out = await encodeImage(src, 1600, 0.85, false); // JPEG — Telegram у админов покажет как фото
  if ('close' in src) src.close();
  return out;
}

/** Зарегистрировать уже известную картинку (только что загруженную админом). */
export function primeImage(id: number, blob: Blob, size: Size) {
  const key = `${id}:${size}`;
  memory.set(key, URL.createObjectURL(blob));
  idbPut(key, blob);
}
