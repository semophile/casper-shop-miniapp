// Импорт товара из пересланного поста канала (одиночное фото или альбом).
// Альбом приходит отдельными сообщениями с общим media_group_id — каждое
// дописывает свои фото в одну карточку, подпись заполняет поля.
import { api, db, cache, tasks } from 'sdk';
import { eq, and } from 'sdk/db';
import { products, images } from '../schema.js';
import { parsePost, guessCategory } from './parse.js';
import { listCategories, now, bumpCatalogVersion } from './repo.js';

export function importKeyOf(message) {
  const origin = message.forward_origin;
  if (message.media_group_id) return `mg:${message.media_group_id}`;
  if (origin?.type === 'channel') return `ch:${origin.chat?.id}:${origin.message_id}`;
  return `m:${message.chat.id}:${message.message_id}`;
}

export function postUrlOf(message) {
  const o = message.forward_origin;
  if (o?.type === 'channel' && o.chat?.username) return `https://t.me/${o.chat.username}/${o.message_id}`;
  if (o?.type === 'channel' && o.chat?.id) return `https://t.me/c/${String(o.chat.id).replace(/^-100/, '')}/${o.message_id}`;
  return '';
}

function pickSizes(photo) {
  const sizes = [...photo].sort((a, b) => a.width * a.height - b.width * b.height);
  const full = [...sizes].reverse().find((p) => Math.max(p.width, p.height) <= 1600) || sizes[sizes.length - 1];
  const thumb = sizes.find((p) => Math.max(p.width, p.height) >= 640) || full;
  return { thumb, full };
}

export function looksLikePost(message) {
  const text = message.caption ?? message.text ?? '';
  return !!(message.forward_origin || message.photo || /(price|цена|size|размер|cond)\b|\d[\d .]*₽/i.test(text));
}

export async function importMessage(message) {
  const key = importKeyOf(message);
  const text = message.caption ?? (message.photo ? '' : message.text) ?? '';
  const parsed = text.trim() ? parsePost(text) : null;
  const postUrl = postUrlOf(message);
  const t = now();

  let fields = {};
  if (parsed) {
    const cats = await listCategories();
    fields = {
      title: parsed.title, brand: parsed.brand, size: parsed.size, condition: parsed.condition,
      price: parsed.price, description: parsed.description, badge: parsed.badge, status: parsed.status,
      categoryId: guessCategory(parsed.title, cats, parsed.size),
    };
    if (postUrl) fields.postUrl = postUrl;
  }

  const [row] = await db.insert(products)
    // фото альбома без подписи создают скрытый черновик; подпись его откроет
    .values({ importKey: key, postUrl, createdAt: t, updatedAt: t, status: 'hidden', ...fields })
    .onConflictDoUpdate({ target: products.importKey, set: { updatedAt: t, ...fields } })
    .returning()
    .run();

  if (message.photo?.length) {
    const { thumb, full } = pickSizes(message.photo);
    const [thumbBytes, fullBytes] = await Promise.all([
      api.getFileContent(thumb.file_id),
      thumb.file_id === full.file_id ? null : api.getFileContent(full.file_id),
    ]);
    // порядок фото в альбоме = порядок сообщений в канале
    const sort = message.forward_origin?.message_id ?? message.message_id;
    const dup = await db.select({ id: images.id }).from(images)
      .where(and(eq(images.owner, 'product'), eq(images.ownerId, row.id), eq(images.fileId, full.file_unique_id))).get();
    if (!dup) {
      await db.insert(images).values({
        owner: 'product', ownerId: row.id, sort, mime: 'image/jpeg',
        thumb: thumbBytes, full: fullBytes || thumbBytes,
        width: full.width, height: full.height, fileId: full.file_unique_id,
      }).run();
    }
  }

  await bumpCatalogVersion();

  // один отчёт на альбом — через небольшую паузу, когда долетят все фото
  if (await cache.add(`imp:${key}`, 1, { ttl: 300 })) {
    await tasks.enqueue('importDone', { productId: row.id, chatId: message.chat.id }, { delay: message.media_group_id ? 5 : 2 });
  }
  return row.id;
}
