// Заявка «под заказ»: create → photo (по одной) → send. По шагам, чтобы
// каждый запрос оставался небольшим, даже если клиент прикладывает 5 фото.
import { api, db, cache, InputFile, EndpointError } from 'sdk';
import { eq, and, asc } from 'sdk/db';
import { requests, images } from '../schema.js';
import { decode } from '../lib/b64.js';
import { now } from '../lib/repo.js';
import { toAdmins, esc, userLine, contactButton } from '../lib/notify.js';

const MAX_PHOTOS = 5;
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

async function ownRequest(id, userId) {
  const r = await db.select().from(requests).where(and(eq(requests.id, Number(id)), eq(requests.userId, userId))).get();
  if (!r) throw new EndpointError('Заявка не найдена', { code: 'NOT_FOUND' });
  if (r.status !== 'draft') throw new EndpointError('Заявка уже отправлена', { code: 'ALREADY_SENT' });
  return r;
}

export default async function (input, ctx) {
  const user = ctx.initData?.user;
  if (!user?.id) throw new EndpointError('Откройте магазин из Telegram', { code: 'NO_USER' });
  const action = input?.action;

  if (action === 'create') {
    const text = String(input.text || '').trim().slice(0, 2000);
    if (!text && !input.photos) throw new EndpointError('Опишите вещь или приложите фото', { code: 'EMPTY' });
    const n = await cache.incr(`rl:req:${user.id}`, 1, { ttl: 3600 });
    if (n > 8) throw new EndpointError('Слишком много заявок подряд. Попробуйте через час или напишите менеджеру.', { code: 'RATE' });
    const [row] = await db.insert(requests).values({
      userId: user.id, username: user.username || '', name: [user.first_name, user.last_name].filter(Boolean).join(' '),
      text, status: 'draft', createdAt: now(),
    }).returning().run();
    return { id: row.id };
  }

  if (action === 'photo') {
    const r = await ownRequest(input.id, user.id);
    const count = await db.$count(images, and(eq(images.owner, 'request'), eq(images.ownerId, r.id)));
    if (count >= MAX_PHOTOS) throw new EndpointError(`Не больше ${MAX_PHOTOS} фото`, { code: 'TOO_MANY' });
    const bytes = decode(String(input.data || ''));
    if (!bytes.length || bytes.length > MAX_PHOTO_BYTES) throw new EndpointError('Фото не подошло, попробуйте другое', { code: 'BAD_PHOTO' });
    const mime = /^image\/(jpeg|png|webp)$/.test(input.mime) ? input.mime : 'image/jpeg';
    await db.insert(images).values({ owner: 'request', ownerId: r.id, sort: count, mime, thumb: bytes, full: bytes }).run();
    return { ok: true };
  }

  if (action === 'send') {
    const r = await ownRequest(input.id, user.id);
    const photos = await db.select({ id: images.id, mime: images.mime, data: images.full }).from(images)
      .where(and(eq(images.owner, 'request'), eq(images.ownerId, r.id))).orderBy(asc(images.sort)).all();

    const caption = [
      `<b>Заявка под заказ #${r.id}</b>`,
      `От: ${userLine(user)}`,
      '',
      r.text ? esc(r.text) : '<i>Без описания — смотрите фото</i>',
    ].join('\n').slice(0, 1000);

    const ext = (m) => (m === 'image/png' ? 'png' : m === 'image/webp' ? 'webp' : 'jpg');
    const files = photos.map((p, i) => new InputFile(p.data, `request-${r.id}-${i + 1}.${ext(p.mime)}`, { type: p.mime }));

    // кнопку даём только при наличии username; без него в тексте есть ссылка-упоминание
    const reply_markup = user.username ? { inline_keyboard: [[contactButton(user)]] } : undefined;
    await toAdmins(async (chatId) => {
      if (files.length === 1) {
        return api.sendPhoto({ chat_id: chatId, photo: files[0], caption, parse_mode: 'HTML', reply_markup });
      }
      if (files.length > 1) {
        await api.sendMediaGroup({ chat_id: chatId, media: files.map((f) => ({ type: 'photo', media: f })) });
      }
      return api.sendMessage({ chat_id: chatId, text: caption, parse_mode: 'HTML', reply_markup, link_preview_options: { is_disabled: true } });
    });

    await db.update(requests).set({ status: 'sent' }).where(eq(requests.id, r.id)).run();
    // фото уже у админов в Telegram — в базе не храним
    await db.delete(images).where(and(eq(images.owner, 'request'), eq(images.ownerId, r.id))).run();
    return { ok: true, id: r.id };
  }

  throw new EndpointError('Неизвестное действие', { code: 'BAD_ACTION' });
}
