# Casper Shop — Telegram Mini App

Магазин с вкладками «Наличие» и «Под заказ», карточкой товара и админкой. Фон — интерактивная WebGL-сцена с дымом и частицами, которая реагирует на касания.

- **Открыть в Telegram:** [@caspershpbot](https://t.me/caspershpbot?startapp)
- **Стек:** React, TypeScript, Vite, WebGL, Telegram Serverless (tgcloud)

> Код опубликован для портфолио. Токены ботов, `.env`, базы данных, служебные файлы деплоя и сборки в репозиторий не входят.

---

# Casper Shop — мини-апп

Бот: @caspershpbot. Мини-апп: https://app9092398357.tgcloud.ai/ (Telegram Serverless).

## Как устроено

- `src/` — интерфейс (React + Vite): вкладки «Наличие» и «Под заказ», карточка товара, админка.
- `src/components/parallax/` — фон с нитями (`CasperParallaxBackground`, настройки в `config.ts`).
- `tgcloud/` — серверная часть на Telegram Serverless:
  - `endpoints/` — функции для мини-аппа: `bootstrap` (каталог), `img` (картинки), `request` (заявки), `admin` (админка);
  - `handlers/message.js` — /start и импорт пересланных постов канала;
  - `handlers/callback_query.js` — кнопки под отчётом об импорте;
  - `lib/parse.js` — разбор поста канала в карточку;
  - `tasks/setup.js` — первичная настройка (категории, демо, кнопка меню).
- Админы: `tgcloud/lib/config.js` → `ADMIN_IDS` (+ дополнительные — в админке).

## Обновить

```bash
export TGCLOUD_TOKEN=app9092398357:…   # токен CLI из BotFather → Serverless → CLI Access
npm run deploy                          # сборка + выкладка
npx tgcloud migrate --safe              # только если менялся tgcloud/schema.js
```

Локально: `npm run dev` — в обычном браузере работает на демо-данных (без Telegram).
