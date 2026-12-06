# 🐈 CatMap

Telegram Mini App для людей, которые кормят дворовых котов. Помогает понять, **кормили ли уже сегодня котов на точке**, отмечать визиты и котов, договариваться о графике с другими кормящими.

Бот: [@BotCatMap_bot](https://t.me/BotCatMap_bot) · Пилот: Минск и Минский район.

> Статус: в разработке, фаза 0–1. См. [дорожную карту](docs/ROADMAP.md).

## Документация

- [Продукт: проблема, пользователи, решения, метрики пилота](docs/PRODUCT.md)
- [Архитектура и стек](docs/ARCHITECTURE.md)
- [Дорожная карта](docs/ROADMAP.md)
- [Схема БД](supabase/migrations/)

## Стек

Next.js (App Router) · TypeScript · Tailwind CSS · Telegram Mini Apps SDK · MapLibre GL + OpenFreeMap · Supabase (Postgres + PostGIS + Storage) · Vercel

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

Чтобы открыть приложение внутри Telegram, нужен HTTPS-адрес: деплой на Vercel или туннель (`cloudflared tunnel --url http://localhost:3000`). Этот адрес указывается в @BotFather → Bot Settings → Configure Mini App.
