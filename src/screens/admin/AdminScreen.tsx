// Админка внутри мини-аппа: товары, категории, лента «У нас заказывают», тексты.
import { useEffect, useMemo, useState, type MutableRefObject } from 'react';
import { call, rub, type AdminSettings, type Category, type FeedItem, type Product, type ProductStatus } from '../../lib/api';
import { useCatalog } from '../../lib/store';
import { confirm, haptic } from '../../lib/tg';
import { Img, useToast, type Phase } from '../../components/ui';
import { IconBack, IconCross, IconDown, IconPlus, IconTrash, IconUp } from '../../components/icons';
import PhotoManager, { toItems, type PhotoItem } from './PhotoManager';

type Section = 'products' | 'categories' | 'feed' | 'settings';
const SECTIONS: { id: Section; label: string }[] = [
  { id: 'products', label: 'Товары' },
  { id: 'categories', label: 'Категории' },
  { id: 'feed', label: 'Лента' },
  { id: 'settings', label: 'Тексты' },
];
const STATUS: { id: ProductStatus; label: string }[] = [
  { id: 'active', label: 'Наличие' },
  { id: 'reserved', label: 'Бронь' },
  { id: 'sold', label: 'Продано' },
  { id: 'hidden', label: 'Скрыт' },
];
const STATUS_LABEL: Record<ProductStatus, string> = { active: 'в наличии', reserved: 'бронь', sold: 'продано', hidden: 'скрыт' };

// ---------- товары ----------

function ProductsList({ products, onEdit, onNew }: { products: Product[]; onEdit: (id: number) => void; onNew: () => void }) {
  const [filter, setFilter] = useState<'all' | ProductStatus>('all');
  const { reload } = useCatalog();
  const toast = useToast();
  const demo = products.filter((p) => p.isDemo).length;
  const list = filter === 'all' ? products : products.filter((p) => p.status === filter);

  const dropDemo = async () => {
    if (!(await confirm(`Удалить ${demo} демо-карточек?`))) return;
    await call('admin', { action: 'deleteDemo' });
    await reload();
    toast('Демо-карточки удалены');
  };

  return (
    <>
      <div className="tip">
        <b>Быстрый способ:</b> перешлите пост из канала боту — карточка создастся сама, с фото, ценой, размером и ссылкой на пост.
      </div>
      <button className="btn btn--primary btn--block" style={{ marginTop: 12 }} onClick={() => { haptic.tap(); onNew(); }}>
        <IconPlus size={20} /> Добавить товар вручную
      </button>
      {demo > 0 && (
        <button className="btn btn--ghost btn--block btn--small" style={{ marginTop: 8 }} onClick={dropDemo}>
          Удалить демо-карточки ({demo})
        </button>
      )}
      <div className="filters">
        {(['all', 'active', 'reserved', 'sold', 'hidden'] as const).map((f) => (
          <button key={f} className="chip" aria-pressed={filter === f} onClick={() => { haptic.select(); setFilter(f); }}>
            {f === 'all' ? 'Все' : STATUS_LABEL[f]}
            <span className="chip__n">{f === 'all' ? products.length : products.filter((p) => p.status === f).length}</span>
          </button>
        ))}
      </div>
      <div className="list">
        {list.map((p) => (
          <button key={p.id} className="list-row" onClick={() => { haptic.tap(); onEdit(p.id); }}>
            <span style={{ position: 'relative', width: 54, height: 54, borderRadius: 12, overflow: 'hidden', flex: 'none', background: '#0b0a09' }}>
              <Img image={p.images[0]} className="list-row__img" alt="" />
            </span>
            <span className="list-row__main">
              <span className="list-row__t" style={{ display: 'block' }}>{p.title || 'Без названия'}</span>
              <span className="list-row__s" style={{ display: 'block' }}>{rub(p.price)}{p.size ? ` · ${p.size}` : ''}</span>
            </span>
            <span className={`pill pill--${p.status}`}>{STATUS_LABEL[p.status]}</span>
          </button>
        ))}
        {list.length === 0 && <div className="notice" style={{ margin: 0 }}>Здесь пока пусто.</div>}
      </div>
    </>
  );
}

function ProductEditor({ product, categories, onDone }: { product: Product | null; categories: Category[]; onDone: () => void }) {
  const { reload } = useCatalog();
  const toast = useToast();
  const [f, setF] = useState(() => ({
    title: product?.title ?? '', brand: product?.brand ?? '', categoryId: product?.categoryId ?? null as number | null,
    price: product?.price ? String(product.price) : '', size: product?.size ?? '', condition: product?.condition ?? '',
    description: product?.description ?? '', postUrl: product?.postUrl ?? '', badge: product?.badge ?? '',
    status: (product?.status ?? 'active') as ProductStatus,
  }));
  const [photos, setPhotos] = useState<PhotoItem[]>(() => toItems(product?.images ?? []));
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const uploading = photos.some((p) => p.busy);

  const save = async () => {
    if (!f.title.trim()) { toast('Укажите название', 'error'); return; }
    setSaving(true);
    try {
      await call('admin', {
        action: 'saveProduct',
        product: {
          ...f, id: product?.id, price: f.price.replace(/\D/g, '') || null,
          imageIds: photos.filter((p) => p.id).map((p) => p.id),
          extImages: photos.filter((p) => !p.id && p.url).map((p) => p.url),
        },
      });
      await reload();
      toast(product ? 'Сохранено' : 'Товар добавлен');
      onDone();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally { setSaving(false); }
  };

  const remove = async () => {
    if (!product || !(await confirm('Удалить товар насовсем?'))) return;
    await call('admin', { action: 'deleteProduct', id: product.id });
    await reload();
    toast('Товар удалён');
    onDone();
  };

  return (
    <>
      <button className="back-link" onClick={() => { haptic.tap(); onDone(); }}><IconBack size={18} /> Все товары</button>
      <h2 className="sheet__title" style={{ marginTop: 6 }}>{product ? 'Редактировать' : 'Новый товар'}</h2>

      <div className="field"><span className="field__label">Фото — первое станет обложкой</span>
        <PhotoManager items={photos} onChange={setPhotos} />
      </div>
      <label className="field"><span className="field__label">Название</span>
        <input className="input" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="худи gucci" />
      </label>
      <label className="field"><span className="field__label">Бренд</span>
        <input className="input" value={f.brand} onChange={(e) => set('brand', e.target.value)} placeholder="Gucci" />
      </label>
      <label className="field"><span className="field__label">Категория</span>
        <select className="select" value={f.categoryId ?? ''} onChange={(e) => set('categoryId', e.target.value ? Number(e.target.value) : null)}>
          <option value="">Без категории</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <label className="field"><span className="field__label">Цена, ₽</span>
          <input className="input" inputMode="numeric" value={f.price} onChange={(e) => set('price', e.target.value)} placeholder="15500" />
        </label>
        <label className="field"><span className="field__label">Размер</span>
          <input className="input" value={f.size} onChange={(e) => set('size', e.target.value)} placeholder="L" />
        </label>
      </div>
      <label className="field"><span className="field__label">Состояние</span>
        <input className="input" value={f.condition} onChange={(e) => set('condition', e.target.value)} placeholder="9/10" />
      </label>
      <label className="field"><span className="field__label">Описание</span>
        <textarea className="textarea" value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="Необязательно" />
      </label>
      <label className="field"><span className="field__label">Ссылка на пост</span>
        <input className="input" value={f.postUrl} onChange={(e) => set('postUrl', e.target.value)} placeholder="https://t.me/ceo_casper/667" />
        <span className="field__hint">Уйдёт менеджеру в сообщении «Хочу купить»</span>
      </label>
      <label className="field"><span className="field__label">Метка на фото</span>
        <input className="input" value={f.badge} onChange={(e) => set('badge', e.target.value)} placeholder="едет, новинка…" />
      </label>
      <div className="field"><span className="field__label">Статус</span>
        <div className="status-seg">
          {STATUS.map((s) => (
            <button key={s.id} aria-pressed={f.status === s.id} onClick={() => { haptic.select(); set('status', s.id); }}>{s.label}</button>
          ))}
        </div>
      </div>
      <div className="editor-actions">
        <button className="btn btn--primary btn--block" onClick={save} disabled={saving || uploading}>
          {saving ? <span className="spinner" /> : null} {uploading ? 'Загружаем фото…' : 'Сохранить'}
        </button>
        {product && <button className="btn btn--danger btn--block" onClick={remove}><IconTrash size={18} /> Удалить товар</button>}
      </div>
    </>
  );
}

// ---------- категории ----------

function CategoriesPanel({ categories }: { categories: Category[] }) {
  const { reload } = useCatalog();
  const toast = useToast();
  const [rows, setRows] = useState(categories);
  const [title, setTitle] = useState('');
  useEffect(() => setRows(categories), [categories]);

  const saveRow = async (c: Category) => {
    await call('admin', { action: 'saveCategory', category: c });
    await reload();
    toast('Сохранено');
  };
  const add = async () => {
    if (!title.trim()) return;
    await call('admin', { action: 'saveCategory', category: { title } });
    setTitle('');
    await reload();
    toast('Категория добавлена');
  };
  const del = async (c: Category) => {
    if (!(await confirm(`Удалить категорию «${c.title}»? Товары останутся, просто без категории.`))) return;
    await call('admin', { action: 'deleteCategory', id: c.id });
    await reload();
  };
  const move = async (i: number, d: number) => {
    const a = [...rows];
    const j = i + d;
    if (j < 0 || j >= a.length) return;
    haptic.select();
    [a[i], a[j]] = [a[j], a[i]];
    setRows(a);
    await call('admin', { action: 'reorderCategories', ids: a.map((c) => c.id) });
    reload();
  };

  return (
    <>
      <div className="tip">Слова через запятую помогают боту сам определять категорию, когда вы пересылаете пост.</div>
      <div className="list">
        {rows.map((c, i) => (
          <div key={c.id} className="cat-row">
            <div className="cat-row__main">
              <input className="input" value={c.title} onChange={(e) => setRows((r) => r.map((x) => (x.id === c.id ? { ...x, title: e.target.value } : x)))} onBlur={() => saveRow(rows[i])} />
              <input className="input" style={{ fontSize: 14 }} value={c.keywords} placeholder="худи, кофта, свитшот"
                onChange={(e) => setRows((r) => r.map((x) => (x.id === c.id ? { ...x, keywords: e.target.value } : x)))} onBlur={() => saveRow(rows[i])} />
            </div>
            <div className="cat-row__tools">
              <button className="mini-btn" aria-label="Выше" onClick={() => move(i, -1)}><IconUp size={16} /></button>
              <button className="mini-btn" aria-label="Ниже" onClick={() => move(i, 1)}><IconDown size={16} /></button>
              <button className="mini-btn mini-btn--danger" aria-label="Удалить" onClick={() => del(c)}><IconTrash size={16} /></button>
            </div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Новая категория" />
        <button className="btn btn--primary btn--small" style={{ height: 50 }} onClick={add}><IconPlus size={18} /></button>
      </div>
    </>
  );
}

// ---------- лента «У нас заказывают» ----------

function FeedPanel({ feed }: { feed: FeedItem[] }) {
  const { reload } = useCatalog();
  const toast = useToast();
  const [editing, setEditing] = useState<FeedItem | 'new' | null>(null);
  const [rows, setRows] = useState(feed);
  useEffect(() => setRows(feed), [feed]);

  const move = async (i: number, d: number) => {
    const a = [...rows];
    const j = i + d;
    if (j < 0 || j >= a.length) return;
    haptic.select();
    [a[i], a[j]] = [a[j], a[i]];
    setRows(a);
    await call('admin', { action: 'reorderFeed', ids: a.map((x) => x.id) });
    reload();
  };
  const toggle = async (it: FeedItem) => {
    haptic.select();
    await call('admin', { action: 'saveFeed', item: { id: it.id, brand: it.brand, title: it.title, imageId: it.image?.id, imageUrl: it.image?.url, active: !it.active } });
    reload();
  };

  if (editing) {
    return <FeedEditor item={editing === 'new' ? null : editing} onDone={() => { setEditing(null); reload(); }} toast={toast} />;
  }
  return (
    <>
      <div className="tip">Вещи, которые клиенты уже заказали. Они бегут лентой на вкладке «Под заказ» — так видно, что магазин живой. Можно отправить сюда товар прямо из отчёта бота кнопкой «В ленту».</div>
      <button className="btn btn--primary btn--block" style={{ marginTop: 12 }} onClick={() => { haptic.tap(); setEditing('new'); }}>
        <IconPlus size={20} /> Добавить в ленту
      </button>
      <div className="list">
        {rows.map((it, i) => (
          <div key={it.id} className="list-row" style={{ cursor: 'default' }}>
            <button style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0, textAlign: 'left' }} onClick={() => { haptic.tap(); setEditing(it); }}>
              <span style={{ position: 'relative', width: 54, height: 54, borderRadius: 12, overflow: 'hidden', flex: 'none', background: '#0b0a09' }}>
                <Img image={it.image} className="list-row__img" alt="" />
              </span>
              <span className="list-row__main">
                <span className="list-row__t" style={{ display: 'block' }}>{it.brand}</span>
                <span className="list-row__s" style={{ display: 'block' }}>{it.title}</span>
              </span>
            </button>
            <button className="toggle" role="switch" aria-checked={it.active} aria-label="Показывать" onClick={() => toggle(it)} />
            <div style={{ display: 'grid', gap: 4 }}>
              <button className="mini-btn" aria-label="Выше" onClick={() => move(i, -1)}><IconUp size={14} /></button>
              <button className="mini-btn" aria-label="Ниже" onClick={() => move(i, 1)}><IconDown size={14} /></button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function FeedEditor({ item, onDone, toast }: { item: FeedItem | null; onDone: () => void; toast: ReturnType<typeof useToast> }) {
  const [brand, setBrand] = useState(item?.brand ?? '');
  const [title, setTitle] = useState(item?.title ?? '');
  const [photos, setPhotos] = useState<PhotoItem[]>(() => toItems(item?.image ? [item.image] : []));
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!brand.trim() && !title.trim()) { toast('Укажите бренд или название', 'error'); return; }
    setSaving(true);
    try {
      const ph = photos[0];
      await call('admin', { action: 'saveFeed', item: { id: item?.id, brand, title, imageId: ph?.id ?? null, imageUrl: ph && !ph.id ? ph.url : '', active: item?.active ?? true } });
      toast('Сохранено');
      onDone();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setSaving(false); }
  };
  const remove = async () => {
    if (!item || !(await confirm('Убрать из ленты?'))) return;
    await call('admin', { action: 'deleteFeed', id: item.id });
    onDone();
  };
  return (
    <>
      <button className="back-link" onClick={() => { haptic.tap(); onDone(); }}><IconBack size={18} /> Вся лента</button>
      <div className="field"><span className="field__label">Фото</span><PhotoManager items={photos} onChange={setPhotos} max={1} /></div>
      <label className="field"><span className="field__label">Бренд</span>
        <input className="input" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Stone Island" />
      </label>
      <label className="field"><span className="field__label">Что заказали</span>
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ghost overshirt" />
      </label>
      <div className="editor-actions">
        <button className="btn btn--primary btn--block" onClick={save} disabled={saving || photos.some((p) => p.busy)}>Сохранить</button>
        {item && <button className="btn btn--danger btn--block" onClick={remove}><IconTrash size={18} /> Убрать из ленты</button>}
      </div>
    </>
  );
}

// ---------- тексты и ссылки ----------

function SettingsPanel() {
  const toast = useToast();
  const { reload } = useCatalog();
  const [s, setS] = useState<AdminSettings | null>(null);
  const [owners, setOwners] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    call<{ settings: AdminSettings; owners: number[] }>('admin', { action: 'getSettings' })
      .then((r) => { setS(r.settings); setOwners(r.owners); })
      .catch((e) => toast((e as Error).message, 'error'));
  }, [toast]);
  if (!s) return <div className="progress">Загружаем…</div>;
  const set = (k: keyof AdminSettings, v: string) => setS({ ...s, [k]: v } as AdminSettings);

  const save = async () => {
    setSaving(true);
    try {
      const r = await call<{ settings: AdminSettings }>('admin', { action: 'saveSettings', settings: s });
      setS(r.settings);
      await reload();
      toast('Сохранено');
    } catch (e) { toast((e as Error).message, 'error'); } finally { setSaving(false); }
  };

  return (
    <>
      <label className="field" style={{ marginTop: 0 }}><span className="field__label">Менеджер (username)</span>
        <input className="input" value={s.managerUsername} onChange={(e) => set('managerUsername', e.target.value)} placeholder="CeoCasper" />
      </label>
      <label className="field"><span className="field__label">Сообщение менеджеру при «Купить»</span>
        <textarea className="textarea" value={s.buyTemplate} onChange={(e) => set('buyTemplate', e.target.value)} />
        <span className="field__hint">Метки: {'{товар}'} {'{размер}'} {'{цена}'} {'{ссылка}'} {'{бренд}'}. Строка с пустой меткой не попадёт в сообщение.</span>
      </label>
      <label className="field"><span className="field__label">Ссылка на отзывы</span>
        <input className="input" value={s.reviewsUrl} onChange={(e) => set('reviewsUrl', e.target.value)} />
      </label>
      <label className="field"><span className="field__label">Канал</span>
        <input className="input" value={s.channelUrl} onChange={(e) => set('channelUrl', e.target.value)} />
      </label>
      <label className="field"><span className="field__label">Текст на вкладке «Под заказ»</span>
        <textarea className="textarea" style={{ minHeight: 90 }} value={s.customIntro} onChange={(e) => set('customIntro', e.target.value)} />
      </label>
      <label className="field"><span className="field__label">Условия работы</span>
        <textarea className="textarea" style={{ minHeight: 200 }} value={s.termsText} onChange={(e) => set('termsText', e.target.value)} />
      </label>
      <label className="field"><span className="field__label">Дополнительные админы (Telegram ID через запятую)</span>
        <input className="input" value={(s.extraAdmins || []).join(', ')} onChange={(e) => setS({ ...s, extraAdmins: e.target.value as unknown as number[] })} placeholder="123456789" />
        <span className="field__hint">Основные: {owners.join(', ')} — их убрать нельзя. Чтобы получать заявки, админ должен нажать /start у бота.</span>
      </label>
      <div className="editor-actions">
        <button className="btn btn--primary btn--block" onClick={save} disabled={saving}>{saving ? <span className="spinner" /> : null} Сохранить</button>
      </div>
    </>
  );
}

// ---------- экран ----------

export default function AdminScreen({ phase, initialRoute, backRef, onClose }: {
  phase: Phase;
  initialRoute: string;
  backRef: MutableRefObject<(() => boolean) | null>;
  onClose: () => void;
}) {
  const { data } = useCatalog();
  const [section, setSection] = useState<Section>('products');
  const [editId, setEditId] = useState<number | 'new' | null>(() => {
    const m = initialRoute.match(/^product\/(\d+)$/);
    return m ? Number(m[1]) : null;
  });

  useEffect(() => {
    backRef.current = () => {
      if (editId !== null) { setEditId(null); return true; }
      return false;
    };
    return () => { backRef.current = null; };
  }, [editId, backRef]);

  const products = useMemo(() => data?.products ?? [], [data]);
  const editing = typeof editId === 'number' ? products.find((p) => p.id === editId) ?? null : null;

  return (
    <div className="admin" data-phase={phase}>
      <div className="admin__head">
        <div className="admin__top">
          <h1 className="admin__title">Админка</h1>
          <button className="icon-btn" aria-label="Закрыть админку" onClick={() => { haptic.tap(); onClose(); }}><IconCross size={18} /></button>
        </div>
        {editId === null && (
          <div className="seg" role="tablist">
            {SECTIONS.map((s) => (
              <button key={s.id} role="tab" aria-selected={section === s.id} onClick={() => { haptic.select(); setSection(s.id); }}>{s.label}</button>
            ))}
          </div>
        )}
      </div>
      <div className="admin__body" key={`${section}-${editId}`}>
        {section === 'products' && editId === null && (
          <ProductsList products={products} onEdit={setEditId} onNew={() => setEditId('new')} />
        )}
        {section === 'products' && typeof editId === 'number' && !editing && (
          <div className="notice" style={{ margin: 0 }}>Товар не найден — возможно, его уже удалили.
            <button className="back-link" style={{ display: 'flex', marginTop: 8 }} onClick={() => setEditId(null)}><IconBack size={18} /> Все товары</button>
          </div>
        )}
        {section === 'products' && (editId === 'new' || editing) && (
          <ProductEditor key={String(editId)} product={editing} categories={data?.categories ?? []} onDone={() => setEditId(null)} />
        )}
        {section === 'categories' && <CategoriesPanel categories={data?.categories ?? []} />}
        {section === 'feed' && <FeedPanel feed={data?.feed ?? []} />}
        {section === 'settings' && <SettingsPanel />}
      </div>
    </div>
  );
}
