// Доступ к данным: настройки, каталог, картинки.
import { db, cache } from 'sdk';
import { eq, ne, and, asc, desc, inArray, sql } from 'sdk/db';
import { products, images, categories, showcase, settings } from '../schema.js';
import { ADMIN_IDS, DEFAULT_SETTINGS, PUBLIC_SETTING_KEYS } from './config.js';

export const now = () => Math.floor(Date.now() / 1000);

// ---------- settings ----------

export async function getSettings() {
  const cached = await cache.get('settings:v1');
  if (cached) return { ...DEFAULT_SETTINGS, ...cached };
  const rows = await db.select().from(settings).all();
  const map = {};
  for (const r of rows) map[r.key] = r.value;
  await cache.set('settings:v1', map, { ttl: 300 });
  return { ...DEFAULT_SETTINGS, ...map };
}

export async function saveSettings(patch) {
  for (const [key, value] of Object.entries(patch)) {
    if (!(key in DEFAULT_SETTINGS)) continue;
    await db.insert(settings).values({ key, value })
      .onConflictDoUpdate({ target: settings.key, set: { value } }).run();
  }
  await cache.delete('settings:v1');
}

export function publicSettings(s) {
  const out = {};
  for (const k of PUBLIC_SETTING_KEYS) out[k] = s[k];
  return out;
}

export async function isAdmin(userId) {
  if (!userId) return false;
  if (ADMIN_IDS.includes(Number(userId))) return true;
  const s = await getSettings();
  return (s.extraAdmins || []).map(Number).includes(Number(userId));
}

export async function adminIds() {
  const s = await getSettings();
  return [...new Set([...ADMIN_IDS, ...(s.extraAdmins || []).map(Number)])];
}

// ---------- images ----------

const IMG_META = {
  id: images.id, owner: images.owner, ownerId: images.ownerId, sort: images.sort,
  width: images.width, height: images.height,
};

export async function imagesFor(owner, ownerIds) {
  if (!ownerIds.length) return new Map();
  const rows = await db.select(IMG_META).from(images)
    .where(and(eq(images.owner, owner), inArray(images.ownerId, ownerIds)))
    .orderBy(asc(images.sort), asc(images.id)).all();
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.ownerId)) map.set(r.ownerId, []);
    map.get(r.ownerId).push({ id: r.id, w: r.width, h: r.height });
  }
  return map;
}

// Привязать загруженные картинки к владельцу в заданном порядке, лишние — удалить.
export async function attachImages(owner, ownerId, imageIds) {
  const ids = (imageIds || []).map(Number).filter(Boolean);
  const current = await db.select({ id: images.id }).from(images)
    .where(and(eq(images.owner, owner), eq(images.ownerId, ownerId))).all();
  const drop = current.map((r) => r.id).filter((id) => !ids.includes(id));
  if (drop.length) await db.delete(images).where(inArray(images.id, drop)).run();
  for (let i = 0; i < ids.length; i++) {
    await db.update(images).set({ owner, ownerId, sort: i })
      .where(and(eq(images.id, ids[i]), inArray(images.owner, ['pending', owner]))).run();
  }
}

export async function deleteImagesOf(owner, ownerId) {
  await db.delete(images).where(and(eq(images.owner, owner), eq(images.ownerId, ownerId))).run();
}

// ---------- catalog ----------

function shapeProduct(p, imgs) {
  return {
    id: p.id, title: p.title, brand: p.brand, categoryId: p.categoryId, price: p.price,
    size: p.size, condition: p.condition, description: p.description, postUrl: p.postUrl,
    status: p.status, badge: p.badge, isDemo: !!p.isDemo, createdAt: p.createdAt,
    images: [...(imgs || []).map((i) => ({ id: i.id, w: i.w, h: i.h })), ...((p.extImages || []).map((url) => ({ url })))],
  };
}

const PRODUCT_COLS = {
  id: products.id, title: products.title, brand: products.brand, categoryId: products.categoryId,
  price: products.price, size: products.size, condition: products.condition, description: products.description,
  postUrl: products.postUrl, status: products.status, badge: products.badge, extImages: products.extImages,
  isDemo: products.isDemo, createdAt: products.createdAt,
};

export async function listProducts({ includeHidden = false } = {}) {
  const q = db.select(PRODUCT_COLS).from(products);
  const rows = await (includeHidden ? q : q.where(ne(products.status, 'hidden')))
    .orderBy(desc(products.createdAt), desc(products.id)).all();
  const imgs = await imagesFor('product', rows.map((r) => r.id));
  return rows.map((r) => shapeProduct(r, imgs.get(r.id)));
}

export async function getProduct(id) {
  const row = await db.select(PRODUCT_COLS).from(products).where(eq(products.id, Number(id))).get();
  if (!row) return null;
  const imgs = await imagesFor('product', [row.id]);
  return shapeProduct(row, imgs.get(row.id));
}

export async function listCategories() {
  return db.select().from(categories).orderBy(asc(categories.sort), asc(categories.id)).all();
}

export async function listShowcase({ includeInactive = false } = {}) {
  const q = db.select().from(showcase);
  const rows = await (includeInactive ? q : q.where(eq(showcase.active, true)))
    .orderBy(asc(showcase.sort), desc(showcase.id)).all();
  return rows.map((r) => ({
    id: r.id, brand: r.brand, title: r.title, active: !!r.active,
    image: r.imageId ? { id: r.imageId } : r.imageUrl ? { url: r.imageUrl } : null,
  }));
}

export async function bumpCatalogVersion() {
  await cache.incr('catalog:ver', 1);
}

export { sql };
