// Обёртка над Telegram.WebApp: инициализация, вибро, ссылки, кнопка «назад».

/* eslint-disable @typescript-eslint/no-explicit-any */
type TgWebApp = any;

declare global {
  interface Window {
    Telegram?: { WebApp?: TgWebApp };
  }
}

export const tg: TgWebApp | undefined = window.Telegram?.WebApp;
export const inTelegram = !!tg?.initData;

const atLeast = (v: string) => !!tg?.isVersionAtLeast?.(v);

export function initTelegram() {
  if (!tg) return;
  try {
    tg.ready();
    tg.expand();
    if (atLeast('6.1')) {
      tg.setHeaderColor('#000000');
      tg.setBackgroundColor('#000000');
    }
    if (atLeast('7.10')) tg.setBottomBarColor?.('#000000');
    if (atLeast('7.7')) tg.disableVerticalSwipes();
  } catch {
    /* старый клиент — работаем без этого */
  }
}

export const userId: number | undefined = tg?.initDataUnsafe?.user?.id;

// ---------- вибро ----------

const hf = () => (atLeast('6.1') ? tg?.HapticFeedback : null);

export const haptic = {
  tap: () => hf()?.impactOccurred('light'),
  soft: () => hf()?.impactOccurred('soft'),
  medium: () => hf()?.impactOccurred('medium'),
  rigid: () => hf()?.impactOccurred('rigid'),
  select: () => hf()?.selectionChanged(),
  success: () => hf()?.notificationOccurred('success'),
  error: () => hf()?.notificationOccurred('error'),
  warning: () => hf()?.notificationOccurred('warning'),
};

// ---------- ссылки ----------

export function openLink(url: string) {
  if (!url) return;
  const isTg = /^https?:\/\/t\.me\//i.test(url) || url.startsWith('tg://');
  if (tg && isTg && atLeast('6.1')) {
    tg.openTelegramLink(url.replace(/^http:/, 'https:'));
  } else if (tg?.openLink) {
    tg.openLink(url);
  } else {
    window.open(url, '_blank', 'noopener');
  }
}

export function managerLink(username: string, text?: string) {
  const u = String(username || '').replace(/^@/, '');
  return `https://t.me/${u}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

// ---------- кнопка «назад» ----------

let backHandler: (() => void) | null = null;
const onBack = () => backHandler?.();

export function setBackButton(handler: (() => void) | null) {
  if (!tg?.BackButton || !atLeast('6.1')) return;
  if (backHandler) tg.BackButton.offClick(onBack);
  backHandler = handler;
  if (handler) {
    tg.BackButton.onClick(onBack);
    tg.BackButton.show();
  } else {
    tg.BackButton.hide();
  }
}

export function confirm(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (tg && atLeast('6.2')) tg.showConfirm(message, (ok: boolean) => resolve(!!ok));
    else resolve(window.confirm(message));
  });
}

export function onTelegramEvent(name: string, cb: () => void) {
  tg?.onEvent?.(name, cb);
  return () => tg?.offEvent?.(name, cb);
}

export const startParam: string = (() => {
  const q = new URLSearchParams(location.search);
  return q.get('open') || tg?.initDataUnsafe?.start_param || '';
})();
