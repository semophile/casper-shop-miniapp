// Только для разработки в обычном браузере: имитирует серверные функции.
import type { Catalog, Product, Category, FeedItem, AdminSettings } from './api';
import { ApiError } from './api';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const asAdmin = !new URLSearchParams(location.search).has('guest');

const categories: Category[] = [
  'Худи и кофты', 'Куртки', 'Футболки', 'Штаны', 'Обувь', 'Аксессуары',
].map((title, i) => ({ id: i + 1, title, keywords: '', sort: i }));

const base = [
  ['худи gucci', 'Gucci', 1, 15500, 'L (фит скину)', '9/10 (нюанс)', 'hoodie', ''],
  ['cp company dd shell', 'C.P. Company', 2, 33000, '14 (S)', '9/10', 'jacket', 'едет'],
  ['nike blazer x readymade', 'Nike × Readymade', 5, 6590, '43,5', '8/10 (нюанс в комах)', 'sneaker', ''],
  ['кофта off white', 'Off-White', 1, 13000, 'L', '9/10', 'sweater', ''],
  ['goth money records OG 2019', 'Goth Money Records', 3, 8000, 'M', '9/10', 'tee', ''],
  ['cargo stone island', 'Stone Island', 4, 11900, '32', '9/10', 'pants', ''],
  ['зипка stone island', 'Stone Island', 1, 18900, 'XL', '10/10', 'hoodie', ''],
  ['пуховик moncler maya', 'Moncler', 2, 64000, '3 (L)', '9/10', 'jacket', ''],
  ['футболка chrome hearts', 'Chrome Hearts', 3, 21000, 'M', '9/10', 'tee', 'новинка'],
] as const;

let products: Product[] = Array.from({ length: 21 }, (_, i) => {
  const b = base[i % base.length];
  return {
    id: i + 1, title: b[0], brand: b[1], categoryId: b[2], price: b[3] + (i >= base.length ? 500 * i : 0),
    size: b[4], condition: b[5], description: i === 0 ? 'Оригинал, бирки на месте. Фит скину в личке.' : '',
    postUrl: 'https://t.me/ceo_casper/667', status: i === 4 ? 'reserved' : i === 7 ? 'sold' : 'active',
    badge: b[7], isDemo: true, createdAt: 1797000000 - i * 3600, images: [{ url: `/demo/${b[6]}.svg` }, { url: `/demo/${base[(i + 1) % base.length][6]}.svg` }],
  };
});

let feed: FeedItem[] = [
  { id: 1, brand: 'Calvin Klein', title: 'Puffer', active: true, image: { url: '/demo/jacket.svg' } },
  { id: 2, brand: 'True Religion', title: 'Jeans', active: true, image: { url: '/demo/pants.svg' } },
  { id: 3, brand: 'Adidas', title: 'Micropacer', active: true, image: { url: '/demo/sneaker.svg' } },
];

let settings: AdminSettings = {
  managerUsername: 'CeoCasper',
  channelUrl: 'https://t.me/ceo_casper',
  reviewsUrl: 'https://t.me/ceo_casper/a/1',
  buyTemplate: 'Привет! Хочу купить {товар}\nРазмер: {размер}\nЦена: {цена}\n{ссылка}',
  termsText: 'Условия работы скоро появятся здесь.\n\nПока по любым вопросам пишите менеджеру — ответим и всё расскажем.',
  customIntro: 'Найдём и привезём любую вещь. Пришлите фото или ссылку — менеджер посчитает цену и сроки.',
  extraAdmins: [],
};

const images = new Map<number, { mime: string; thumb: string; full: string }>();
let nextId = 1000;
let version = 1;

function catalog(): Catalog {
  return {
    settings,
    products: products.filter((p) => asAdmin || p.status !== 'hidden'),
    categories: [...categories].sort((a, b) => a.sort - b.sort),
    feed: feed.filter((f) => asAdmin || f.active),
    isAdmin: asAdmin,
    version,
  };
}

let realLoaded = false;
async function loadReal() {
  if (realLoaded || !new URLSearchParams(location.search).has('real')) return;
  realLoaded = true;
  try {
    const fx = (await import('../dev/fixture.json')).default as unknown as { catalog: Catalog; images: Record<string, { mime: string; thumb: string; full: string }> };
    products = fx.catalog.products;
    feed = fx.catalog.feed;
    for (const [id, im] of Object.entries(fx.images)) images.set(Number(id), { mime: im.mime, thumb: im.thumb, full: im.full || im.thumb });
  } catch { /* снимка нет — демо-данные */ }
}

export async function mockCall(name: string, input: Record<string, any>): Promise<unknown> { // eslint-disable-line @typescript-eslint/no-explicit-any
  await loadReal();
  await wait(name === 'img' ? 120 : 380);
  if (name === 'bootstrap') return catalog();
  if (name === 'img') {
    return {
      items: (input.ids as number[]).filter((id) => images.has(id)).map((id) => {
        const im = images.get(id)!;
        return { id, mime: im.mime, data: input.size === 'full' ? im.full : im.thumb };
      }),
    };
  }
  if (name === 'request') {
    if (input.action === 'create') return { id: 1 };
    if (input.action === 'photo') { await wait(400); return { ok: true }; }
    if (input.action === 'send') { await wait(600); return { ok: true, id: 1 }; }
  }
  if (name === 'admin') {
    version++;
    switch (input.action) {
      case 'upload': {
        const id = nextId++;
        images.set(id, { mime: input.mime, thumb: input.thumb, full: input.full || input.thumb });
        return { id };
      }
      case 'saveProduct': {
        const p = input.product;
        if (!p.title) throw new ApiError('Укажите название', 'NO_TITLE', 'ENDPOINT_ERROR');
        const imgs = [...(p.imageIds || []).map((id: number) => ({ id })), ...(p.extImages || []).map((url: string) => ({ url }))];
        if (p.id) {
          products = products.map((x) => (x.id === p.id ? { ...x, ...p, price: p.price ? Number(p.price) : null, images: imgs } : x));
        } else {
          products = [{ ...p, id: nextId++, isDemo: false, createdAt: Date.now() / 1000, images: imgs, price: p.price ? Number(p.price) : null }, ...products];
        }
        return { product: products.find((x) => x.id === p.id) || products[0] };
      }
      case 'deleteProduct': products = products.filter((p) => p.id !== input.id); return { ok: true };
      case 'deleteDemo': { const n = products.filter((p) => p.isDemo).length; products = products.filter((p) => !p.isDemo); return { removed: n }; }
      case 'saveCategory': {
        const c = input.category;
        if (c.id) { const x = categories.find((k) => k.id === c.id)!; x.title = c.title; x.keywords = c.keywords; return { id: c.id }; }
        const id = nextId++; categories.push({ id, title: c.title, keywords: c.keywords || '', sort: categories.length }); return { id };
      }
      case 'deleteCategory': {
        const i = categories.findIndex((c) => c.id === input.id); if (i >= 0) categories.splice(i, 1);
        products = products.map((p) => (p.categoryId === input.id ? { ...p, categoryId: null } : p));
        return { ok: true };
      }
      case 'reorderCategories': (input.ids as number[]).forEach((id, i) => { const c = categories.find((k) => k.id === id); if (c) c.sort = i; }); return { ok: true };
      case 'saveFeed': {
        const it = input.item;
        const image = it.imageId ? { id: it.imageId } : it.imageUrl ? { url: it.imageUrl } : null;
        if (it.id) { feed = feed.map((f) => (f.id === it.id ? { ...f, ...it, image } : f)); return { id: it.id }; }
        const id = nextId++; feed = [{ id, brand: it.brand, title: it.title, active: it.active !== false, image }, ...feed]; return { id };
      }
      case 'deleteFeed': feed = feed.filter((f) => f.id !== input.id); return { ok: true };
      case 'reorderFeed': { const ids = input.ids as number[]; feed = ids.map((id) => feed.find((f) => f.id === id)!).filter(Boolean); return { ok: true }; }
      case 'getSettings': return { settings, owners: [5611584010, 839767456] };
      case 'saveSettings': settings = { ...settings, ...input.settings }; return { settings };
    }
  }
  throw new ApiError('Неизвестный вызов', 'BAD', 'ENDPOINT_ERROR');
}
