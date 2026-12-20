import { createRoot } from 'react-dom/client';
import '@fontsource-variable/onest/wght.css';
import './styles.css';
import App from './App';
import { initTelegram } from './lib/tg';

initTelegram();

// Без StrictMode: двойной монтаж в разработке убивал бы WebGL-контекст фона.
createRoot(document.getElementById('root')!).render(<App />);

// лапы для карточки товара — заранее, чтобы анимация открытия шла без задержки
const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback || ((cb: () => void) => setTimeout(cb, 800));
idle(() => ['/img/paw-left.webp', '/img/paw-right.webp'].forEach((src) => { const i = new Image(); i.src = src; i.decode?.().catch(() => {}); }));
