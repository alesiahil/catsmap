# 🐈 CatsMap

Telegram Mini App и веб-приложение (PWA) для людей, которые кормят дворовых котов. Помогает понять, **кормили ли уже сегодня котов на точке**, отмечать визиты и котов, договариваться о графике с другими кормящими.

Бот: [@BotCatMap_bot](https://t.me/BotCatMap_bot) · Сайт: [catsmap.netlify.app](https://catsmap.netlify.app) · Пилот: Минск и Минский район.

> Статус: в разработке, фаза 0–1. См. [дорожную карту](docs/ROADMAP.md).

## Документация

- [Продукт: проблема, пользователи, решения, метрики пилота](docs/PRODUCT.md)
- [Архитектура и стек](docs/ARCHITECTURE.md)
- [Дорожная карта](docs/ROADMAP.md)
- [Схема БД](supabase/migrations/)

## Стек

Next.js (App Router) · TypeScript · Tailwind CSS · Telegram Mini Apps SDK · MapLibre GL + OpenFreeMap · Supabase (Postgres + PostGIS + Storage) · Netlify

## Локальный запуск

Нужен Node.js 22+.

```bash
npm install                  # заодно копирует фоновый поток карты в public/maplibre
cp .env.example .env.local   # заполнить ключи Supabase и Telegram
# Supabase → SQL Editor: применить файлы из supabase/migrations/ по порядку
npm run check:setup          # проверка: ключи, таблицы, PostGIS, хранилище, бот
npm run seed:demo            # демо-данные (можно перезапускать)
npm run dev                  # http://localhost:3000, вне Telegram работает тестовый пользователь
```

Чтобы открыть приложение внутри Telegram, нужен HTTPS-адрес: деплой на Netlify или туннель (`cloudflared tunnel --url http://localhost:3000`). Этот адрес указывается в @BotFather → Bot Settings → Configure Mini App.

Вход в браузере и в установленном приложении (PWA) — по OpenID Connect. В мини-приложении @BotFather → бот → **Login Widget**:
- в **Allowed URLs** добавить `https://catsmap.netlify.app` и `https://catsmap.netlify.app/api/auth/telegram/callback`;
- **Client Secret** записать в переменную `TELEGRAM_LOGIN_CLIENT_SECRET` (в Netlify — с галочкой Secret).

На `localhost` «Вход через Telegram» не работает — там используется тестовый пользователь.

## Деплой (Netlify)

Сайт собирается из `main` автоматически. Ключи из `.env.example` задаются в Netlify → Project configuration → Environment variables. Галочку Secret ставить только настоящим секретам: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_LOGIN_CLIENT_SECRET`, `SUPABASE_SECRET_KEY`, `SESSION_SECRET`. Иначе проверка секретов Netlify остановит сборку, найдя публичное значение в документации.

Проверка после деплоя: `https://catsmap.netlify.app/api/health` — какие ключи не заданы или заданы неверно (без значений).
