// Каталог: мгновенный старт из локального кэша + обновление с сервера.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { call, type Catalog } from './api';

const LS_KEY = 'casper:catalog:v1';

function readCache(): Catalog | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as Catalog) : null;
  } catch { return null; }
}

interface Ctx {
  data: Catalog | null;
  error: string;
  loading: boolean;
  reload: () => Promise<void>;
}

const CatalogCtx = createContext<Ctx>({ data: null, error: '', loading: true, reload: async () => {} });

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Catalog | null>(readCache);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);

  const reload = useCallback(async () => {
    const n = ++seq.current;
    setLoading(true);
    try {
      const fresh = await call<Catalog>('bootstrap');
      if (n !== seq.current) return;
      setData(fresh);
      setError('');
      try { localStorage.setItem(LS_KEY, JSON.stringify({ ...fresh, isAdmin: false })); } catch { /* квота */ }
    } catch (e) {
      if (n === seq.current) setError((e as Error).message || 'Не удалось загрузить каталог');
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const value = useMemo(() => ({ data, error, loading, reload }), [data, error, loading, reload]);
  return <CatalogCtx.Provider value={value}>{children}</CatalogCtx.Provider>;
}

export const useCatalog = () => useContext(CatalogCtx);

// ---------- шина прокрутки для фона ----------
// Активный экран сообщает свою прокрутку; фон читает её в своём кадре (без React).

export const scrollBus = {
  y: 0,
  epoch: 0, // меняется при смене источника — чтобы фон не принял скачок за рывок
  source: '' as string,
  report(source: string, y: number) {
    if (source !== this.source) { this.source = source; this.epoch++; }
    this.y = y;
  },
};
