// Всё, что нужно витрине при открытии, одним запросом.
import { cache } from 'sdk';
import { getSettings, publicSettings, isAdmin, listProducts, listCategories, listShowcase } from '../lib/repo.js';

export default async function (input, ctx) {
  const user = ctx.initData?.user || {};
  const admin = await isAdmin(user.id);
  const version = (await cache.get('catalog:ver')) || 0;

  // Каталог одинаков для всех покупателей — держим его в кэше до следующего изменения.
  let catalog = admin ? null : await cache.get(`catalog:${version}`);
  if (!catalog) {
    const [s, products, categories, feed] = await Promise.all([
      getSettings(), listProducts({ includeHidden: admin }), listCategories(), listShowcase({ includeInactive: admin }),
    ]);
    catalog = { settings: publicSettings(s), products, categories, feed };
    if (!admin) {
      try { await cache.set(`catalog:${version}`, catalog, { ttl: 3600 }); } catch { /* больше 64 КБ — просто без кэша */ }
    }
  }
  return { ...catalog, isAdmin: admin, version };
}
