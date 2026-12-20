// Входящие сообщения боту.
// Покупатели: /start → кнопка магазина. Админы: пересланный пост → карточка товара.
import { api, cache } from 'sdk';
import { APP_URL } from '../lib/config.js';
import { isAdmin, getSettings } from '../lib/repo.js';
import { importMessage, looksLikePost } from '../lib/importer.js';

function shopKeyboard(s) {
  return {
    inline_keyboard: [
      [{ text: 'Открыть магазин', web_app: { url: APP_URL } }],
      [{ text: 'Написать менеджеру', url: `https://t.me/${s.managerUsername}` }],
    ],
  };
}

const ADMIN_HELP = [
  '<b>Как добавлять товары</b>',
  'Перешлите сюда пост из канала (можно альбом) — карточка создастся сама: фото, название, бренд, размер, состояние, цена и ссылка на пост. Служебный текст вроде доставки и @ника отрезается.',
  '',
  'Остальное — в мини-аппе: кнопка «Админка» вверху витрины.',
].join('\n');

export default async function (message) {
  if (message.chat?.type !== 'private') return;
  const from = message.from || {};
  const text = (message.text || '').trim();
  const admin = await isAdmin(from.id);
  const s = await getSettings();

  if (text.startsWith('/start')) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: 'Casper Shop — вещи в наличии и под заказ.\nОткройте магазин кнопкой ниже.',
      reply_markup: shopKeyboard(s),
    });
    if (admin) {
      await api.sendMessage({ chat_id: message.chat.id, text: ADMIN_HELP, parse_mode: 'HTML' });
    }
    return;
  }

  if (admin && (text === '/help' || text === '/admin')) {
    await api.sendMessage({
      chat_id: message.chat.id, text: ADMIN_HELP, parse_mode: 'HTML',
      reply_markup: { inline_keyboard: [[{ text: 'Открыть админку', web_app: { url: `${APP_URL}?open=admin` } }]] },
    });
    return;
  }

  if (admin && looksLikePost(message)) {
    await importMessage(message);
    return;
  }

  // Всем остальным — не чаще раза в 10 минут, чтобы бот не «спорил» с человеком
  if (await cache.add(`hint:${from.id}`, 1, { ttl: 600 })) {
    await api.sendMessage({
      chat_id: message.chat.id,
      text: 'Каталог — в магазине, а по вопросам пишите менеджеру.',
      reply_markup: shopKeyboard(s),
    });
  }
}
