// Отдаёт картинки из базы в base64 (у Serverless нет файлового хранилища).
// Клиент кэширует их у себя навсегда: картинка с данным id никогда не меняется.
import { db, EndpointError } from 'sdk';
import { inArray } from 'sdk/db';
import { images } from '../schema.js';
import { encode } from '../lib/b64.js';
import { isAdmin } from '../lib/repo.js';

const MAX = { thumb: 12, full: 3 };

export default async function (input, ctx) {
  const size = input?.size === 'full' ? 'full' : 'thumb';
  const ids = [...new Set((input?.ids || []).map(Number).filter(Boolean))].slice(0, MAX[size]);
  if (!ids.length) throw new EndpointError('Не указаны картинки', { code: 'NO_IDS' });

  const col = size === 'full' ? images.full : images.thumb;
  const rows = await db.select({ id: images.id, owner: images.owner, mime: images.mime, data: col })
    .from(images).where(inArray(images.id, ids)).all();

  const needAdmin = rows.some((r) => r.owner === 'request' || r.owner === 'pending');
  const admin = needAdmin ? await isAdmin(ctx.initData?.user?.id) : false;

  return {
    items: rows
      .filter((r) => r.data && (admin || (r.owner !== 'request' && r.owner !== 'pending')))
      .map((r) => ({ id: r.id, mime: r.mime, data: encode(r.data) })),
  };
}
