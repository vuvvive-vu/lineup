# togetherly — совместный просмотр

Чёрный минимал, синк хоста, чат, аватары.

## Локально
```bash
npm install
npm start
# http://localhost:3000
```

Переменные окружения можно положить в `.env` в корне проекта (файл читается при старте, в git не попадает):

```ini
PORT=3000
DATABASE_URL=postgres://...        # без него — режим памяти (всё исчезает после рестарта)
JWT_SECRET=длинная_случайная_строка
ADMIN_PASSWORD=пароль_для_/admin
EMAIL_API_KEY=re_...               # Resend; без него письма не отправляются
EMAIL_FROM=noreply@your-domain.ru  # домен должен быть подтверждён в Resend
ALLOWED_ORIGINS=https://your-domain.ru
```

## Диагностика
- `GET /api/health` — показывает, подключена ли БД и настроена ли почта.
- В логах при старте: `DB: подключена` / `❌ режим памяти`, `EMAIL: ключ задан` / `❌ EMAIL_API_KEY не задан`.
- Если письмо не отправилось, код подтверждения печатается в лог: `[AUTH] ❌ Письмо не отправлено. Код подтверждения для ...`.

## Деплой на Render
1. Залей папку на GitHub (создай репозиторий `lineup` и залей все файлы кроме `node_modules` и `data`)
2. Зайди на https://dashboard.render.com → New → Web Service → Connect GitHub → выбери `lineup`
3. Настройки:
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Environment: `Node`
   - Plan: Free
4. Deploy → получишь `https://lineup-xxxx.onrender.com`

`render.yaml` уже в репозитории — можно также нажать `New → Blueprint` и выбрать репо.

> На Free плане файлы `data/*.json` сбрасываются при перезапуске. Для продакшена подключи Render Disk или замени на БД (Supabase/Mongo).
