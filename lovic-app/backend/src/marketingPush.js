// Recordatorios push del tablero de marketing (/tablero/).
// Son dinámicos: salen según la fecha y la hora de cada publicación e historia del plan
// (frontend/build/tablero/plan.json, el que se publica) y de los cambios que se hacen en el tablero (fecha/hora).
// Cada 5 minutos revisa qué toca avisar; cada aviso se manda una sola vez (tabla mkt_push_log).
const fs   = require('fs');
const path = require('path');
const cron = require('node-cron');
const db   = require('./database/db');
const { webpush } = require('./config/vapid');

// Primero el plan publicado (lo actualiza el deploy automático del tablero).
// Si no está o está dañado, el de la carpeta del código, como antes.
const PLAN_PATHS = [
  path.join(__dirname, '../../frontend/build/tablero/plan.json'),
  path.join(__dirname, '../../frontend/public/tablero/plan.json'),
];
function readPlan() {
  for (const p of PLAN_PATHS) {
    try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { /* probar el siguiente */ }
  }
  return null;
}
const URL = '/tablero/index.html';
const WINDOW_MIN = 40;          // si el servidor estuvo caído, avisos de hasta 40 min atrás todavía salen
const DIGEST = '07:30';         // resumen de la mañana (por defecto; se cambia en cfg.digest)
const CLOSE  = '21:15';         // cierre del día (por defecto; se cambia en cfg.close)

const KN = { r: 'reel', c: 'carrusel', h: 'historias de venta' };
const pad = n => String(n).padStart(2, '0');

// ── Hora de Colombia (UTC-5, sin horario de verano) ────────────────────────────
const coNow = () => new Date(Date.now() - 5 * 3600e3);           // usar getUTC*
const coYmd = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const coAt  = (ymd, hhmm) => { const [y, m, d] = ymd.split('-').map(Number); const [h, mi] = String(hhmm).split(':').map(Number); return new Date(Date.UTC(y, m - 1, d, h || 0, mi || 0)); };
const addDays = (ymd, n) => { const d = coAt(ymd, '00:00'); d.setUTCDate(d.getUTCDate() + n); return coYmd(d); };
const hora = hhmm => { const [h, m] = String(hhmm).split(':').map(Number); return `${h % 12 || 12}${m ? ':' + pad(m) : ''} ${h < 12 ? 'am' : 'pm'}`; };
const label = (s, p) => String(s).replace('{hora}', hora(p.time));

async function ensureTables() {
  await db.query(`CREATE TABLE IF NOT EXISTS mkt_push_log (
    k       VARCHAR(190) PRIMARY KEY,
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
}

async function loadState() {
  const [rows] = await db.query('SELECT ns, k, v FROM mkt_state');
  const S = { checks: {}, tareas: {}, sem: {}, posts: {}, cfg: {} };
  for (const r of rows) { try { if (S[r.ns]) S[r.ns][r.k] = JSON.parse(r.v); } catch { /* ignorar */ } }
  return S;
}

async function people() {
  const emails = (process.env.MARKETING_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  const [trainers] = await db.query(`SELECT id, name FROM users WHERE role = 'trainer'`);
  let mkt = [];
  if (emails.length) [mkt] = await db.query(`SELECT id, name FROM users WHERE LOWER(email) IN (?)`, [emails]);
  return { L: trainers, A: mkt };
}

// Qué necesita cada paso antes (igual que en la página)
const DEP = { r: { send: ['grab', 'vo'], edit: ['send'], ok: ['edit', 'cap'], prog: ['ok'], pub: ['prog'], share: ['pub'], resp: ['pub'], nums: ['pub'] },
              c: { design: ['fotos'], ok: ['design', 'cap'], prog: ['ok'], pub: ['prog'], share: ['pub'], resp: ['pub'], nums: ['pub'] }, h: { pub: ['txt'] } };

function build(plan, S) {
  const posts = plan.posts.filter(p => !(S.posts[p.id] && S.posts[p.id].skip)).map(p => {
    const o = S.posts[p.id] || {};
    return { ...p, d: o.fecha || p.d, time: o.hora || p.time || '18:00' };
  });
  const done = (p, sid) => {
    const v = S.tareas[`st_${p.id}_${sid}`];
    if (v && v.v) return true;
    if (v && v.v !== undefined && sid !== 'grab') return false;
    if (sid === 'cap' && p.k === 'c' && p.capok) return true;
    if (p.k === 'h' && sid === 'txt' && p.hn) return true;
    if (p.k === 'h' && sid === 'pub' && p.hn) { let n = 0; for (let i = 0; i < p.hn; i++) { const x = S.tareas[`hs_${p.id}_${i}`]; if (x && x.v) n++; } if (n >= p.hn) return true; }
    if (sid === 'grab' && p.filmed) return true;
    if (sid === 'grab' && p.rid) {
      const keys = Object.keys(S.checks).filter(k => k.startsWith(p.rid + '-'));
      return keys.length > 0 && keys.every(k => S.checks[k]);
    }
    return false;
  };
  const steps = p => (plan.steps[p.k] || []).filter(s => s[0] !== 'vo' || p.vo);
  // Bloqueado: le falta un paso de otra persona
  const blocked = (p, sid, who) => (DEP[p.k][sid] || []).some(d => { const st = steps(p).find(x => x[0] === d); return st && st[2] !== who && !done(p, d); });
  // Vencida: ya pasó su día y no salió (no se avisa hasta que la muevan o la descarten)
  const lapsed = (p, today) => p.d < today && !done(p, 'pub');
  return { posts, done, steps, blocked, lapsed };
}

// Qué le queda pendiente hoy a cada persona (para el resumen y el cierre)
function pendingFor(who, plan, S, P, today) {
  const out = [];
  const story = (plan.stories || []).find(s => s.date === today);
  if (who === 'L' && story) {
    const n = story.items.filter((_, i) => S.checks[`sw${story.di}-${i}`]).length;
    if (n < story.items.length) out.push(`${story.items.length - n} historias por subir`);
  }
  if (who === 'L' && !Object.keys(S.sem).some(k => /^w\d{8}$/.test(k))) out.push('Cargar tus números (punto de partida)');
  if (who === 'L') {
    const leads = Object.entries(S.tareas).filter(([k, v]) => /^lead_/.test(k) && v && v.n && !v.del && !['cliente', 'perdido'].includes(v.st));
    for (const [, l] of leads) {
      if ((l.st || 'nuevo') === 'nuevo') out.push(`responderle a ${l.n}`);
      else if (l.next && l.next <= today) out.push(`seguimiento a ${l.n}`);
    }
  }
  const lap = P.posts.filter(p => p.k !== 'h' && P.lapsed(p, today)).length;
  if (lap) out.push(`decidir qué pasa con ${lap === 1 ? '1 publicación que no salió' : lap + ' publicaciones que no salieron'}`);
  for (const p of P.posts) for (const [sid, t, w, off] of P.steps(p)) {
    const mine = w === who || w === 'LA' || (who === 'A' && w === 'IA');
    if (!mine || P.done(p, sid) || P.lapsed(p, today) || P.blocked(p, sid, w)) continue;
    const due = addDays(p.d, off);
    if (due > today) continue;
    if (sid === 'nums' && !P.done(p, 'pub')) continue;
    if (['pub', 'share', 'resp'].includes(sid) && due < addDays(today, -3)) continue;
    out.push((w === 'IA' ? 'anaísIA: ' : '') + label(t, p) + (due < today ? ' (atrasado)' : ''));
  }
  return out;
}

// Lista de avisos de hoy: { k, to: 'L'|'A', at: Date, title, body }
function events(plan, S, P, today) {
  const ev = [];
  const cfg = S.cfg || {};
  const add = (k, to, at, title, body) => ev.push({ k: `${today}|${k}|${to}`, to, at, title, body });

  // 1. Resumen de la mañana
  for (const who of ['L', 'A']) {
    const items = pendingFor(who, plan, S, P, today);
    if (items.length) add('digest', who, coAt(today, cfg.digest || DIGEST),
      `☀️ Hoy ${items.length === 1 ? 'te toca 1 cosa' : `te tocan ${items.length} cosas`}`,
      items.slice(0, 3).join(' · ') + (items.length > 3 ? ` y ${items.length - 3} más` : ''));
  }

  // 2. Cada historia, a su hora, si no se ha subido
  const story = (plan.stories || []).find(s => s.date === today);
  if (story) story.items.forEach((it, i) => {
    if (S.checks[`sw${story.di}-${i}`]) return;
    add(`story${i}`, 'L', coAt(today, it.time), `📱 Historia ${it.n} de ${story.items.length}`, `${it.label} — toca para ver cómo hacerla.`);
  });

  // 3. Publicaciones de hoy, alrededor de su hora
  for (const p of P.posts.filter(x => x.d === today)) {
    const T = coAt(p.d, p.time), m = 60e3;
    if (p.k === 'h') {
      if (!P.done(p, 'pub')) add(`sec_${p.id}`, 'L', coAt(today, '10:00'), '💬 Hoy van historias de venta', `${p.t}. Están en Guía → Historias de venta.`);
      continue;
    }
    if (!P.done(p, 'prog') && !P.done(p, 'pub'))
      add(`prog_${p.id}`, 'L', new Date(T - 180 * m), `⏰ Hoy a las ${hora(p.time)} sale el ${KN[p.k]}`, `«${p.t}». ¿Ya está programado en Instagram?`);
    if (!P.done(p, 'pub'))
      add(`pub_${p.id}`, 'L', new Date(+T + 15 * m), `¿Ya salió «${p.t}»?`, 'Confírmalo en el tablero y compártelo en historias.');
    if (P.done(p, 'pub') && !P.done(p, 'resp'))
      add(`resp_${p.id}`, 'L', new Date(+T + 60 * m), '💬 Responde los comentarios', `De «${p.t}». La primera hora es la que más cuenta.`);
  }

  // 4. Pasos de preparación que vencen hoy: aviso 3 horas antes de la hora de la publicación.
  //    Si varios caen a la misma hora para la misma persona, van juntos en un solo aviso.
  const groups = {};
  for (const p of P.posts) for (const [sid, t, w, off] of P.steps(p)) {
    if (off >= 0 || P.done(p, sid) || sid === 'prog' || P.lapsed(p, today) || P.blocked(p, sid, w)) continue;
    if (addDays(p.d, off) !== today) continue;
    const at = new Date(coAt(today, p.time) - 180 * 60e3);
    const to = w === 'IA' ? ['A'] : w === 'LA' ? ['L', 'A'] : [w];
    for (const who of to) {
      const g = groups[who + '|' + at.getTime()] = groups[who + '|' + at.getTime()] || { who, at, items: [] };
      g.items.push({ k: `${p.id}_${sid}`, txt: (w === 'IA' ? 'anaísIA entrega: ' : '') + label(t, p) + ` (${KN[p.k]} «${p.t}», sale ${p.d === addDays(today, 1) ? 'mañana' : 'el ' + Number(p.d.slice(8))})` });
    }
  }
  for (const g of Object.values(groups)) {
    const k = 'steps_' + g.items.map(i => i.k).join('+').slice(0, 120);
    if (g.items.length === 1) add(k, g.who, g.at, '📌 Para hoy', g.items[0].txt);
    else add(k, g.who, g.at, `📌 ${g.items.length} pendientes para hoy`, g.items.map(i => i.txt).slice(0, 3).join(' · ') + (g.items.length > 3 ? ` y ${g.items.length - 3} más` : ''));
  }

  // 5. Cierre del día
  for (const who of ['L', 'A']) {
    const items = pendingFor(who, plan, S, P, today);
    if (items.length) add('close', who, coAt(today, cfg.close || CLOSE),
      `🌙 ${items.length === 1 ? 'Te falta 1 cosa' : `Te faltan ${items.length} cosas`} para cerrar el día`, items.slice(0, 3).join(' · '));
  }

  // 6. Domingo: cargar los números de la semana
  const dow = coAt(today, '12:00').getUTCDay();
  if (dow === 0) {
    const mon = addDays(today, -6).replace(/-/g, '');
    if (!S.sem['w' + mon]) add('nums', 'L', coAt(today, cfg.numeros || '18:00'), '📊 Carga los números de la semana', 'Son 2 minutos. Toca para ir al formulario.');
  }
  return ev;
}

async function sendTo(users, payload) {
  for (const u of users) {
    const [subs] = await db.query('SELECT endpoint, subscription FROM push_subscriptions WHERE user_id = ?', [u.id]);
    for (const s of subs) {
      try { await webpush.sendNotification(JSON.parse(s.subscription), JSON.stringify(payload)); }
      catch (err) {
        if (err.statusCode === 410 || err.statusCode === 404)
          await db.query('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?', [u.id, s.endpoint]);
      }
    }
  }
}

async function run() {
  const plan = readPlan();
  if (!plan) return;
  const S = await loadState();
  const P = build(plan, S);
  const now = coNow(), today = coYmd(now);
  const due = events(plan, S, P, today).filter(e => e.at <= now && now - e.at < WINDOW_MIN * 60e3);
  if (!due.length) return;
  const who = await people();
  for (const e of due) {
    const [r] = await db.query('INSERT IGNORE INTO mkt_push_log (k) VALUES (?)', [e.k]);
    if (!r.affectedRows) continue;                       // ya se mandó
    await sendTo(who[e.to] || [], { title: e.title, body: e.body, url: URL });
    console.log('[mkt-push]', e.k);
  }
}

function startMarketingPush() {
  ensureTables().catch(e => console.error('[mkt-push] tablas:', e.message));
  cron.schedule('*/5 * * * *', () => run().catch(e => console.error('[mkt-push]', e.message)));
}

module.exports = { startMarketingPush, _test: { events, pendingFor, build, coAt, coYmd } };
