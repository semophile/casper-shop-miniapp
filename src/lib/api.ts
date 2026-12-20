// Вызовы серверных функций (Telegram Serverless). Вне Telegram в режиме
// разработки — локальная заглушка с теми же ответами.
import { tg, inTelegram } from './tg';

export type ImageRef = { id?: number; url?: string; w?: number | null; h?: number | null };

export type ProductStatus = 'active' | 'reserved' | 'sold' | 'hidden';

export interface Product {
  id: number;
  title: string;
  brand: string;
  categoryId: number | null;
  price: number | null;
  size: string;
  condition: string;
  description: string;
  postUrl: string;
  status: ProductStatus;
  badge: string;
  isDemo: boolean;
  createdAt: number;
  images: ImageRef[];
}

export interface Category { id: number; title: string; keywords: string; sort: number }

export interface FeedItem { id: number; brand: string; title: string; active: boolean; image: ImageRef | null }

export interface PublicSettings {
  managerUsername: string;
  channelUrl: string;
  reviewsUrl: string;
  buyTemplate: string;
  termsText: string;
  customIntro: string;
}

export interface AdminSettings extends PublicSettings { extraAdmins: number[] }

export interface Catalog {
  settings: PublicSettings;
  products: Product[];
  categories: Category[];
  feed: FeedItem[];
  isAdmin: boolean;
  version: number;
}

export class ApiError extends Error {
  code?: string;
  type?: string;
  constructor(message: string, code?: string, type?: string) {
    super(message);
    this.code = code;
    this.type = type;
  }
}

type MockFn = (name: string, input: Record<string, unknown>) => Promise<unknown>;
let mockImpl: MockFn | null = null;

export async function call<T>(name: string, input: Record<string, unknown> = {}): Promise<T> {
  if (inTelegram && tg?.Serverless) {
    return new Promise<T>((resolve, reject) => {
      tg.Serverless.call(name, input, (err: { message?: string; type?: string; parameters?: { code?: string } } | null, res: T) => {
        if (err) {
          const msg = err.type === 'ENDPOINT_ERROR'
            ? err.message || 'Ошибка'
            : 'Нет связи с магазином. Проверьте интернет и попробуйте ещё раз.';
          reject(new ApiError(msg, err.parameters?.code, err.type));
        } else resolve(res);
      });
    });
  }
  if (import.meta.env.DEV) {
    if (!mockImpl) mockImpl = (await import('./mock')).mockCall;
    return mockImpl(name, input) as Promise<T>;
  }
  throw new ApiError('Откройте магазин из Telegram', 'NOT_IN_TELEGRAM');
}

// ---------- форматирование ----------

export const rub = (n: number | null | undefined) =>
  n || n === 0 ? `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ₽` : 'Цена по запросу';

export function fillTemplate(tpl: string, vars: Record<string, string>) {
  return String(tpl)
    .split('\n')
    .map((line) => {
      let empty = false;
      const res = line.replace(/\{(\S+?)\}/g, (_, k: string) => {
        const v = vars[k];
        if (!v) { empty = true; return ''; }
        return v;
      });
      return empty ? null : res;
    })
    .filter((l): l is string => l !== null)
    .join('\n')
    .trim();
}
