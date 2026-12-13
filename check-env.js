/**
 * Диагностика окружения: node check-env.js
 *
 * Проверяет то, что чаще всего ломается на проде:
 *   1) подключение к Postgres (DATABASE_URL) и наличие таблиц/аккаунтов;
 *   2) ключ Resend (EMAIL_API_KEY) и подтверждение домена из EMAIL_FROM;
 *   3) опционально — реальную отправку письма (TEST_EMAIL=you@mail.ru).
 *
 * Значения берёт из .env в корне проекта (или из переменных окружения).
 */
const fs = require('fs');
const path = require('path');

// тот же мини-загрузчик, что и в server.js
try {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!m) continue;
      let val = m[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
      if (process.env[m[1]] === undefined) process.env[m[1]] = val;
    }
    console.log('· загружен .env');
  } else {
    console.log('· .env не найден — использую переменные окружения');
  }
} catch (e) { console.warn('· .env прочитать не удалось:', e.message); }

const OK = '✅', BAD = '❌', WARN = '⚠️ ';

async function checkDb() {
  const url = process.env.DATABASE_URL;
  console.log('\n── PostgreSQL ─────────────────────────────');
  if (!url) {
    console.log(BAD, 'DATABASE_URL не задан — приложение работает в режиме памяти (аккаунты исчезают после рестарта)');
    return false;
  }
  let shown;
  try {
    const u = new URL(url);
    shown = `${u.hostname}${u.pathname}`;
  } catch { shown = '(не удалось разобрать URL)'; }
  console.log('· адрес:', shown);

  const { Pool } = require('pg');
  const pool = new Pool({
    connectionString: url,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 8000,
    max: 1,
  });
  try {
    const now = await pool.query('SELECT NOW() AS now');
    console.log(OK, 'подключение есть, время БД:', now.rows[0].now.toISOString());

    const tables = await pool.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('users','friend_requests')"
    );
    const names = tables.rows.map(r => r.table_name);
    if (!names.includes('users')) {
      console.log(BAD, 'таблицы users нет — база пустая или это другая БД');
      return false;
    }
    console.log(OK, 'таблица users найдена');

    const cols = await pool.query(
      "SELECT column_name FROM information_schema.columns WHERE table_name='users' AND column_name IN ('email','password_hash','email_verified','verify_token','reset_token','badge','badges')"
    );
    console.log('· колонки:', cols.rows.map(r => r.column_name).join(', ') || '—');

    const total = await pool.query('SELECT COUNT(*)::int AS c FROM users');
    const verified = await pool.query(
      "SELECT COUNT(*)::int AS c FROM users WHERE email IS NOT NULL AND email <> ''"
    );
    console.log(OK, `аккаунтов в базе: ${total.rows[0].c} (из них с email: ${verified.rows[0].c})`);
    if (total.rows[0].c === 0) {
      console.log(WARN, 'база пустая: либо это новая БД, либо старая истекла/удалена');
    }
    return true;
  } catch (e) {
    console.log(BAD, 'не удалось подключиться:', e.message);
    console.log('   Проверь: база существует, не истекла (free Postgres удаляется через 30 дней),');
    console.log('   и в DATABASE_URL стоит Internal/External connection string именно от неё.');
    return false;
  } finally {
    await pool.end().catch(() => {});
  }
}

async function checkEmail() {
  const key = process.env.EMAIL_API_KEY;
  const from = process.env.EMAIL_FROM || 'onboarding@resend.dev';
  console.log('\n── Почта (Resend) ─────────────────────────');
  if (!key) {
    console.log(BAD, 'EMAIL_API_KEY не задан — письма не отправляются вообще');
    return false;
  }
  console.log('· ключ задан, from =', from);

  let domains = [];
  try {
    const r = await fetch('https://api.resend.com/domains', {
      headers: { Authorization: `Bearer ${key}` }
    });
    const text = await r.text();
    if (!r.ok) {
      console.log(BAD, `ключ не принят: HTTP ${r.status}`, text.slice(0, 300));
      return false;
    }
    let data = {};
    try { data = JSON.parse(text); } catch {}
    domains = (data.data || []).map(d => ({ name: d.name, status: d.status }));
    console.log(OK, 'ключ валиден');
    if (!domains.length) {
      console.log(WARN, 'в аккаунте Resend нет ни одного домена — можно слать только на свой email от onboarding@resend.dev');
    } else {
      for (const d of domains) console.log(`   · ${d.name} — ${d.status}`);
    }
  } catch (e) {
    console.log(BAD, 'не удалось обратиться к api.resend.com:', e.message);
    return false;
  }

  const fromDomain = (from.split('@')[1] || '').toLowerCase();
  if (fromDomain && fromDomain !== 'resend.dev') {
    const d = domains.find(x => x.name.toLowerCase() === fromDomain);
    if (!d) {
      console.log(BAD, `домена ${fromDomain} нет в Resend — отправка будет отклонена (403 domain is not verified)`);
      return false;
    }
    if (d.status !== 'verified') {
      console.log(BAD, `домен ${fromDomain} в статусе «${d.status}» — нужен «verified»`);
      return false;
    }
    console.log(OK, `домен ${fromDomain} подтверждён`);
  } else {
    console.log(WARN, 'from на resend.dev — можно писать только на адрес владельца аккаунта Resend');
  }

  const testTo = process.env.TEST_EMAIL;
  if (!testTo) {
    console.log('· реальную отправку не проверяю (задай TEST_EMAIL=твой@адрес и перезапусти)');
    return true;
  }
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [testTo],
        subject: 'togetherly: тест почты',
        html: '<p>Если ты это видишь — почта настроена правильно.</p>'
      })
    });
    const text = await r.text();
    if (!r.ok) {
      console.log(BAD, `тестовое письмо не отправлено: HTTP ${r.status}`, text.slice(0, 500));
      return false;
    }
    let id = '';
    try { id = JSON.parse(text).id || ''; } catch {}
    console.log(OK, `тестовое письмо отправлено на ${testTo}`, id ? `(id: ${id})` : '');
    return true;
  } catch (e) {
    console.log(BAD, 'ошибка отправки:', e.message);
    return false;
  }
}

(async () => {
  const dbOk = await checkDb();
  const mailOk = await checkEmail();

  console.log('\n── Итог ──────────────────────────────────');
  console.log('БД:      ', dbOk ? OK + ' ok' : BAD + ' проблема');
  console.log('Почта:   ', mailOk ? OK + ' ok' : BAD + ' проблема');
  if (!dbOk) console.log('\n→ Пока БД не работает: коды регистрации не отправляются, аккаунты в админке пустые.');
  if (!mailOk) console.log('→ Пока почта не работает: коды не приходят, но код печатается в логах сервера.');
  console.log('');
  process.exitCode = dbOk && mailOk ? 0 : 1;
})();
