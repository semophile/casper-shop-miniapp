// Сообщения админам и форматирование.
import { adminIds } from './repo.js';

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const rub = (n) => (n || n === 0)
  ? `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ₽`
  : '';

export function userLine(u) {
  const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || 'Без имени';
  const link = `<a href="tg://user?id=${u.id}">${esc(name)}</a>`;
  return `${link}${u.username ? ` (@${esc(u.username)})` : ''} · id <code>${u.id}</code>`;
}

export function contactButton(u) {
  return u.username
    ? { text: 'Написать клиенту', url: `https://t.me/${u.username}` }
    : { text: 'Открыть профиль клиента', url: `tg://user?id=${u.id}` };
}

// Отправить каждому админу; ошибки одного (не нажал /start, заблокировал) не мешают другим.
export async function toAdmins(fn) {
  const ids = await adminIds();
  const results = [];
  for (const chatId of ids) {
    try {
      results.push(await fn(chatId));
    } catch (e) {
      console.warn('admin notify failed', chatId, e?.description || e);
    }
  }
  return results;
}
