// Вкладка «Наличие»: логотип, шов-кнопка «под заказ», поиск, сортировка, категории, сетка.
import { memo, useDeferredValue, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useCatalog, scrollBus } from '../lib/store';
import { rub, type Product } from '../lib/api';
import { haptic } from '../lib/tg';
import { prefetchFull } from '../lib/images';
import { Img, Seam } from '../components/ui';
import { IconArrow, IconCheck, IconCross, IconGear, IconSearch, IconSort } from '../components/icons';

type Sort = 'new' | 'cheap' | 'expensive';
const SORTS: { id: Sort; label: string }[] = [
  { id: 'new', label: 'Сначала новые' },
  { id: 'cheap', label: 'Сначала дешевле' },
  { id: 'expensive', label: 'Сначала дороже' },
];
const SORT_SHORT: Record<Sort, string> = { new: 'Новые', cheap: 'Дешевле', expensive: 'Дороже' };
const STATUS_BADGE: Record<string, string> = { reserved: 'бронь', sold: 'продано' };

// на карточке — коротко: «L (фит скину)» → «L», но «14 (S)» оставляем
const shortSize = (s: string) => s.replace(/\s*\(([^)]*)\)/g, (m, inner: string) => (/[а-яё]/i.test(inner) || inner.length > 4 ? '' : m)).trim() || s;

const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export const ProductCard = memo(function ProductCard({ p, index, onOpen }: { p: Product; index: number; onOpen: (p: Product) => void }) {
  const badge = STATUS_BADGE[p.status] || p.badge;
  return (
    <button
      className="card"
      data-status={p.status}
      style={{ ['--i' as string]: index }}
      onPointerDown={() => prefetchFull(p.images[0])}
      onClick={() => { haptic.tap(); onOpen(p); }}
    >
      <div className="card__photo">
        <Img image={p.images[0]} alt={p.title} loading={index < 6 ? 'eager' : 'lazy'} />
        {badge && <span className={`badge ${p.status === 'active' ? '' : 'badge--light'}`}>{badge}</span>}
      </div>
      <div className="card__info">
        {p.brand && <div className="card__brand">{p.brand}</div>}
        <div className="card__title">{p.title}</div>
        <div className="card__row">
          <span className="card__price">{rub(p.price)}</span>
          {p.size && <span className="card__size">{shortSize(p.size)}</span>}
        </div>
      </div>
    </button>
  );
});

function SortMenu({ value, onChange }: { value: Sort; onChange: (s: Sort) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <div className="sort" ref={ref}>
      <button className="sort__btn" aria-haspopup="menu" aria-expanded={open} onClick={() => { haptic.tap(); setOpen((o) => !o); }}>
        <IconSort size={18} /> {SORT_SHORT[value]}
      </button>
      {open && (
        <div className="sort__menu" role="menu">
          {SORTS.map((s) => (
            <button
              key={s.id} role="menuitemradio" aria-checked={value === s.id} className="sort__opt"
              onClick={() => { haptic.select(); onChange(s.id); setOpen(false); }}
            >
              {s.label} {value === s.id && <IconCheck size={18} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function StockScreen({ state, covered, onOpen, onCustom, onAdmin, scrollRef }: {
  state: 'center' | 'left' | 'right';
  covered: boolean;
  onOpen: (p: Product) => void;
  onCustom: () => void;
  onAdmin: () => void;
  scrollRef: RefObject<HTMLDivElement | null>;
}) {
  const { data, error, loading, reload } = useCatalog();
  const [q, setQ] = useState('');
  const query = useDeferredValue(q);
  const [sort, setSort] = useState<Sort>('new');
  const [cat, setCat] = useState<number | null>(null);
  const gridKey = `${cat}-${sort}-${query}`;

  const products = useMemo(() => data?.products.filter((p) => p.status !== 'hidden') ?? [], [data]);

  const counts = useMemo(() => {
    const m = new Map<number, number>();
    for (const p of products) if (p.categoryId) m.set(p.categoryId, (m.get(p.categoryId) || 0) + 1);
    return m;
  }, [products]);
  const cats = useMemo(() => (data?.categories ?? []).filter((c) => counts.get(c.id)), [data, counts]);

  const list = useMemo(() => {
    const nq = norm(query);
    let out = products.filter((p) => (cat ? p.categoryId === cat : true));
    if (nq) {
      const words = nq.split(' ');
      out = out.filter((p) => {
        const hay = norm(`${p.title} ${p.brand} ${p.size} ${p.description}`);
        return words.every((w) => hay.includes(w));
      });
    }
    const rank = (p: Product) => (p.status === 'sold' ? 2 : p.status === 'reserved' ? 1 : 0);
    out = [...out].sort((a, b) => {
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      if (sort === 'cheap') return (a.price ?? Infinity) - (b.price ?? Infinity);
      if (sort === 'expensive') return (b.price ?? -1) - (a.price ?? -1);
      return b.createdAt - a.createdAt;
    });
    return out;
  }, [products, cat, query, sort]);

  const pickCat = (id: number | null) => {
    if (id === cat) return;
    haptic.select();
    setCat(id);
  };

  return (
    <div
      ref={scrollRef}
      className="screen"
      data-state={state === 'center' ? undefined : state}
      data-covered={covered}
      onScroll={(e) => scrollBus.report('stock', e.currentTarget.scrollTop)}
    >
      <div className="screen__inner">
        <header className="hero">
          <img className="hero__logo" src="/img/logo.webp" alt="casper shop" width={1200} height={831} fetchPriority="high" />
          {data?.isAdmin && (
            <button className="hero__admin" onClick={() => { haptic.tap(); onAdmin(); }}>
              <IconGear size={16} /> админка
            </button>
          )}
        </header>

        <button className="seam-cta" onClick={() => { haptic.medium(); onCustom(); }}>
          <Seam radius={18} className="seam-cta__seam" />
          <span className="seam-cta__text">
            <span className="seam-cta__q">Нет нужной вещи?</span>
            <span className="seam-cta__a">Привезём под заказ</span>
          </span>
          <span className="seam-cta__go"><IconArrow size={20} /></span>
        </button>

        <div className="toolbar">
          <div className="toolbar__row">
            <label className="search">
              <IconSearch size={18} />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Бренд, вещь, размер"
                enterKeyHint="search"
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
              />
              {q && <button className="search__clear" aria-label="Очистить" onClick={() => { haptic.tap(); setQ(''); }}><IconCross size={16} /></button>}
            </label>
            <SortMenu value={sort} onChange={setSort} />
          </div>
          {cats.length > 0 && (
            <div className="chips" role="toolbar" aria-label="Категории">
              <button className="chip" aria-pressed={cat === null} onClick={() => pickCat(null)}>
                Все<span className="chip__n">{products.length}</span>
              </button>
              {cats.map((c) => (
                <button key={c.id} className="chip" aria-pressed={cat === c.id} onClick={() => pickCat(c.id)}>
                  {c.title}<span className="chip__n">{counts.get(c.id)}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {error && !data && (
          <div className="empty">
            <div className="empty__title">Каталог не загрузился</div>
            <p className="empty__text">{error}</p>
            <button className="btn btn--primary" onClick={() => { haptic.tap(); reload(); }}>Обновить</button>
          </div>
        )}

        {!data && loading && (
          <div className="grid" aria-busy="true">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="card" style={{ ['--i' as string]: i }}>
                <div className="card__photo"><span className="shimmer" /></div>
                <div className="card__info"><div className="card__title" /></div>
              </div>
            ))}
          </div>
        )}

        {data && list.length > 0 && (
          <div className="grid" key={gridKey}>
            {list.map((p, i) => <ProductCard key={p.id} p={p} index={i} onOpen={onOpen} />)}
          </div>
        )}

        {data && list.length === 0 && (
          <div className="empty">
            <div className="empty__title">{products.length ? 'Ничего не нашли' : 'Скоро здесь будут вещи'}</div>
            <p className="empty__text">
              {products.length ? 'Попробуйте другой запрос или категорию. А нужную вещь можем привезти под заказ.' : 'Пока витрина пустая — закажите любую вещь под заказ.'}
            </p>
            {products.length > 0 && (
              <button className="btn btn--ghost btn--block" onClick={() => { haptic.tap(); setQ(''); setCat(null); }}>Сбросить фильтры</button>
            )}
            <button className="btn btn--primary btn--block" onClick={() => { haptic.medium(); onCustom(); }}>Заказать под себя</button>
          </div>
        )}
      </div>
    </div>
  );
}
