// Кнопки под отчётом об импорте товара (только админы).
import { api, db } from 'sdk';
import { eq } from 'sdk/db';
import { products, showcase, images } from '../schema.js';
import { isAdmin, getProduct, listCategories, deleteImagesOf, now, bumpCatalogVersion } from '../lib/repo.js';
import { productReport, productKeyboard } from '../lib/cards.js';

export default async function (q) {
  const answer = (text) => api.answerCallbackQuery({ callback_query_id: q.id, text });
  if (!(await isAdmin(q.from.id))) return answer('Только для админов');

  const [kind, action, idStr] = String(q.data || '').split(':');
  const id = Number(idStr);
  if (kind !== 'p' || !id) return answer('');

  const p = await getProduct(id);
  if (!p) {
    await answer('Товар уже удалён');
    if (q.message) await api.editMessageReplyMarkup({ chat_id: q.message.chat.id, message_id: q.message.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {});
    return;
  }

  let toast = 'Готово';
  if (['active', 'hidden', 'sold', 'reserved'].includes(action)) {
    await db.update(products).set({ status: action, updatedAt: now() }).where(eq(products.id, id)).run();
    toast = { active: 'Показан в каталоге', hidden: 'Скрыт', sold: 'Отмечен как проданный', reserved: 'Забронирован' }[action];
  } else if (action === 'feed') {
    // копируем первое фото в ленту «У нас заказывают»
    const first = p.images.find((i) => i.id);
    let imageId = null;
    if (first) {
      const src = await db.select().from(images).where(eq(images.id, first.id)).get();
      const [img] = await db.insert(images).values({
        owner: 'showcase', ownerId: 0, mime: src.mime, thumb: src.thumb, full: src.thumb, width: src.width, height: src.height,
      }).returning().run();
      imageId = img.id;
    }
    const [row] = await db.insert(showcase).values({ brand: p.brand, title: p.title, imageId, sort: 0, active: true }).returning().run();
    if (imageId) await db.update(images).set({ ownerId: row.id }).where(eq(images.id, imageId)).run();
    toast = 'Добавлено в ленту';
  } else if (action === 'del') {
    await deleteImagesOf('product', id);
    await db.delete(products).where(eq(products.id, id)).run();
    await bumpCatalogVersion();
    await answer('Удалено');
    if (q.message) {
      await api.editMessageText({
        chat_id: q.message.chat.id, message_id: q.message.message_id,
        text: `Удалено: ${p.title || 'без названия'}`,
      }).catch(() => {});
    }
    return;
  }

  await bumpCatalogVersion();
  await answer(toast);
  const fresh = await getProduct(id);
  if (q.message && fresh) {
    const cats = await listCategories();
    await api.editMessageText({
      chat_id: q.message.chat.id, message_id: q.message.message_id,
      text: productReport(fresh, cats.find((c) => c.id === fresh.categoryId)?.title),
      parse_mode: 'HTML', link_preview_options: { is_disabled: true },
      reply_markup: productKeyboard(fresh),
    }).catch(() => {});
  }
}
