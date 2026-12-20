// Отчёт админу об импортированном товаре + кнопки управления.
import { APP_URL } from './config.js';
import { esc, rub } from './notify.js';

const STATUS_RU = { active: 'в наличии', reserved: 'бронь', sold: 'продано', hidden: 'скрыт' };

export function productReport(p, catTitle) {
  const lines = [
    `<b>${esc(p.title || 'Без названия')}</b>${p.brand ? ` — ${esc(p.brand)}` : ''}`,
    p.price ? `Цена: ${rub(p.price)}` : 'Цена: не найдена',
    p.size ? `Размер: ${esc(p.size)}` : null,
    p.condition ? `Состояние: ${esc(p.condition)}` : null,
    `Категория: ${esc(catTitle || 'без категории')}`,
    `Фото: ${p.images.filter((i) => i.id).length}`,
    `Статус: <b>${STATUS_RU[p.status] || p.status}</b>${p.badge ? ` · метка «${esc(p.badge)}»` : ''}`,
    p.postUrl ? `Пост: ${esc(p.postUrl)}` : 'Пост: ссылки нет (переслано без автора)',
  ].filter(Boolean);
  if (!p.title) lines.push('', 'Подписи не было — заполните карточку в админке.');
  return lines.join('\n');
}

export function productKeyboard(p) {
  const row1 = p.status === 'hidden'
    ? [{ text: 'Показать в каталоге', callback_data: `p:active:${p.id}` }]
    : [{ text: 'Скрыть', callback_data: `p:hidden:${p.id}` }];
  if (p.status !== 'sold') row1.push({ text: 'Продано', callback_data: `p:sold:${p.id}` });
  else row1.push({ text: 'Вернуть в наличие', callback_data: `p:active:${p.id}` });
  return {
    inline_keyboard: [
      row1,
      [{ text: 'В «Последние заказы»', callback_data: `p:feed:${p.id}` }],
      [
        { text: 'Изменить', web_app: { url: `${APP_URL}?open=product-edit-${p.id}` } },
        { text: 'Удалить', callback_data: `p:del:${p.id}` },
      ],
    ],
  };
}
