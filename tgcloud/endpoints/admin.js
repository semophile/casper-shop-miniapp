// Админка: всё редактирование каталога, ленты и текстов. Только для админов.
import { db, EndpointError } from 'sdk';
import { eq, sql } from 'sdk/db';
import { products, images, categories, showcase } from '../schema.js';
import { decode } from '../lib/b64.js';
import {
  isAdmin, getSettings, saveSettings, attachImages, deleteImagesOf, getProduct, now, bumpCatalogVersion,
} from '../lib/repo.js';
import { ADMIN_IDS } from '../lib/config.js';

const STATUSES = ['active', 'reserved', 'sold', 'hidden'];
const str = (v, max = 300) => String(v ?? '').trim().slice(0, max);
const int = (v) => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Math.round(Number(v)));

const actions = {
  async upload({ thumb, full, mime, w, h }) {
    const t = decode(String(thumb || ''));
    const f = full ? decode(String(full)) : t;
    if (!t.length) throw new EndpointError('Пустая картинка', { code: 'EMPTY' });
    if (t.length > 1024 * 1024 || f.length > 3 * 1024 * 1024) throw new EndpointError('Картинка слишком большая', { code: 'TOO_BIG' });
    const [row] = await db.insert(images).values({
      owner: 'pending', ownerId: 0, mime: /^image\/(jpeg|png|webp)$/.test(mime) ? mime : 'image/jpeg',
      thumb: t, full: f, width: int(w), height: int(h),
    }).returning({ id: images.id }).run();
    return { id: row.id };
  },

  async saveProduct({ product: p }) {
    if (!p) throw new EndpointError('Нет данных', { code: 'EMPTY' });
    const values = {
      title: str(p.title, 200), brand: str(p.brand, 120), categoryId: int(p.categoryId), price: int(p.price),
      size: str(p.size, 80), condition: str(p.condition, 120), description: str(p.description, 3000),
      postUrl: str(p.postUrl, 300), status: STATUSES.includes(p.status) ? p.status : 'active', badge: str(p.badge, 40),
      updatedAt: now(),
    };
    if (!values.title) throw new EndpointError('Укажите название', { code: 'NO_TITLE' });
    let id = int(p.id);
    if (id) {
      await db.update(products).set(values).where(eq(products.id, id)).run();
    } else {
      const [row] = await db.insert(products).values({ ...values, createdAt: now() }).returning({ id: products.id }).run();
      id = row.id;
    }
    if (Array.isArray(p.imageIds)) await attachImages('product', id, p.imageIds);
    if (Array.isArray(p.extImages)) {
      await db.update(products).set({ extImages: p.extImages.map((u) => str(u, 300)).filter(Boolean) }).where(eq(products.id, id)).run();
    }
    return { product: await getProduct(id) };
  },

  async deleteProduct({ id }) {
    await deleteImagesOf('product', int(id));
    await db.delete(products).where(eq(products.id, int(id))).run();
    return { ok: true };
  },

  async deleteDemo() {
    const demo = await db.select({ id: products.id }).from(products).where(eq(products.isDemo, true)).all();
    for (const d of demo) await deleteImagesOf('product', d.id);
    await db.delete(products).where(eq(products.isDemo, true)).run();
    return { removed: demo.length };
  },

  async saveCategory({ category: c }) {
    const title = str(c?.title, 60);
    if (!title) throw new EndpointError('Укажите название категории', { code: 'NO_TITLE' });
    const keywords = str(c.keywords, 1000);
    if (int(c.id)) {
      await db.update(categories).set({ title, keywords }).where(eq(categories.id, int(c.id))).run();
      return { id: int(c.id) };
    }
    const max = await db.get(sql`SELECT COALESCE(MAX(sort), 0) AS m FROM categories`);
    const [row] = await db.insert(categories).values({ title, keywords, sort: (max?.m || 0) + 1 }).returning({ id: categories.id }).run();
    return { id: row.id };
  },

  async deleteCategory({ id }) {
    await db.update(products).set({ categoryId: null }).where(eq(products.categoryId, int(id))).run();
    await db.delete(categories).where(eq(categories.id, int(id))).run();
    return { ok: true };
  },

  async reorderCategories({ ids }) {
    for (let i = 0; i < (ids || []).length; i++) await db.update(categories).set({ sort: i }).where(eq(categories.id, int(ids[i]))).run();
    return { ok: true };
  },

  async saveFeed({ item }) {
    const values = {
      brand: str(item?.brand, 80), title: str(item?.title, 160),
      imageId: int(item?.imageId), imageUrl: str(item?.imageUrl, 300), active: item?.active !== false,
    };
    if (!values.brand && !values.title) throw new EndpointError('Укажите бренд или название', { code: 'NO_TITLE' });
    let id = int(item.id);
    if (id) {
      await db.update(showcase).set(values).where(eq(showcase.id, id)).run();
    } else {
      const [row] = await db.insert(showcase).values({ ...values, sort: -now() }).returning({ id: showcase.id }).run();
      id = row.id;
    }
    // картинка ленты принадлежит записи; старые — удаляем
    await attachImages('showcase', id, values.imageId ? [values.imageId] : []);
    return { id };
  },

  async deleteFeed({ id }) {
    await deleteImagesOf('showcase', int(id));
    await db.delete(showcase).where(eq(showcase.id, int(id))).run();
    return { ok: true };
  },

  async reorderFeed({ ids }) {
    for (let i = 0; i < (ids || []).length; i++) await db.update(showcase).set({ sort: i }).where(eq(showcase.id, int(ids[i]))).run();
    return { ok: true };
  },

  async getSettings() {
    return { settings: await getSettings(), owners: ADMIN_IDS };
  },

  async saveSettings({ settings: patch }) {
    const clean = {};
    for (const [k, v] of Object.entries(patch || {})) {
      if (k === 'extraAdmins') clean[k] = (Array.isArray(v) ? v : String(v).split(/[\s,]+/)).map(Number).filter((n) => Number.isFinite(n) && n > 0);
      else if (k === 'managerUsername') clean[k] = str(v, 64).replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '');
      else clean[k] = str(v, 6000);
    }
    await saveSettings(clean);
    return { settings: await getSettings() };
  },
};

export default async function (input, ctx) {
  if (!(await isAdmin(ctx.initData?.user?.id))) throw new EndpointError('Нет доступа', { code: 'FORBIDDEN' });
  const fn = actions[input?.action];
  if (!fn) throw new EndpointError('Неизвестное действие', { code: 'BAD_ACTION' });
  const res = await fn(input);
  if (!['upload', 'getSettings'].includes(input.action)) await bumpCatalogVersion();
  return res;
}

