// Первичная настройка: категории, демо-карточки, лента-заглушка, кнопка меню бота.
// Идемпотентно — можно запускать повторно: npx tgcloud run tasks/setup '{}'
import { api, db } from 'sdk';
import { products, categories, showcase } from '../schema.js';
import { APP_URL, DEFAULT_CATEGORIES } from '../lib/config.js';
import { now, bumpCatalogVersion } from '../lib/repo.js';

const DEMO = [
  { title: 'худи gucci', brand: 'Gucci', cat: 'Худи и кофты', price: 15500, size: 'L', condition: '9/10', img: '/demo/hoodie.svg' },
  { title: 'cp company dd shell', brand: 'C.P. Company', cat: 'Куртки', price: 33000, size: '14 (S)', condition: '9/10', badge: 'едет', img: '/demo/jacket.svg' },
  { title: 'nike blazer x readymade', brand: 'Nike × Readymade', cat: 'Обувь', price: 6590, size: '43,5', condition: '8/10 (нюанс)', img: '/demo/sneaker.svg' },
  { title: 'кофта off white', brand: 'Off-White', cat: 'Худи и кофты', price: 13000, size: 'L', condition: '9/10', img: '/demo/sweater.svg' },
  { title: 'goth money records OG 2019', brand: 'Goth Money Records', cat: 'Футболки', price: 8000, size: 'M', condition: '9/10', img: '/demo/tee.svg' },
  { title: 'cargo stone island', brand: 'Stone Island', cat: 'Штаны', price: 11900, size: '32', condition: '9/10', img: '/demo/pants.svg' },
];

const FEED = [
  { brand: 'Calvin Klein', title: 'Puffer', img: '/demo/jacket.svg' },
  { brand: 'True Religion', title: 'Jeans', img: '/demo/pants.svg' },
  { brand: 'Adidas', title: 'Micropacer', img: '/demo/sneaker.svg' },
];

export default async function (input = {}) {
  const log = [];
  const t = now();

  if ((await db.$count(categories)) === 0) {
    await db.insert(categories).values(DEFAULT_CATEGORIES.map((c, i) => ({ ...c, sort: i }))).run();
    log.push('categories seeded');
  }
  const cats = await db.select().from(categories).all();

  if ((await db.$count(products)) === 0 && input.demo !== false) {
    await db.insert(products).values(DEMO.map((d, i) => ({
      title: d.title, brand: d.brand, price: d.price, size: d.size, condition: d.condition, badge: d.badge || '',
      categoryId: cats.find((c) => c.title === d.cat)?.id ?? null, extImages: [d.img], isDemo: true, status: 'active',
      createdAt: t - i * 60, updatedAt: t,
    }))).run();
    log.push('demo products seeded');
  }

  if ((await db.$count(showcase)) === 0) {
    await db.insert(showcase).values(FEED.map((f, i) => ({ brand: f.brand, title: f.title, imageUrl: f.img, sort: i, active: true }))).run();
    log.push('feed seeded');
  }

  await bumpCatalogVersion();

  if (input.bot !== false) {
    await api.setChatMenuButton({ menu_button: { type: 'web_app', text: 'Магазин', web_app: { url: APP_URL } } });
    await api.setMyCommands({ commands: [{ command: 'start', description: 'Открыть магазин' }] });
    log.push('bot menu configured');
  }
  return log;
}
