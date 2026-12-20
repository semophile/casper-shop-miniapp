// Отчёт админу после импорта поста (альбом успел долететь целиком).
import { api } from 'sdk';
import { getProduct, listCategories } from '../lib/repo.js';
import { productReport, productKeyboard } from '../lib/cards.js';

export default async function ({ productId, chatId }) {
  const p = await getProduct(productId);
  if (!p) return;
  const cats = await listCategories();
  const cat = cats.find((c) => c.id === p.categoryId);
  await api.sendMessage({
    chat_id: chatId,
    text: `${p.title ? 'Карточка создана' : 'Черновик создан'}\n\n${productReport(p, cat?.title)}`,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    reply_markup: productKeyboard(p),
  });
}
