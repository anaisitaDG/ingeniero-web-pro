// Tablero de marketing de Lovic (/tablero/).
// Guarda checks, tareas, números semanales, resultados de publicaciones y configuración
// como pares clave-valor por espacio (ns). Acceso: entrenadoras (role=trainer) y los
// correos listados en MARKETING_EMAILS (separados por coma) en el .env.
const router = require('express').Router();
const db = require('../database/db');
const { requireAuth } = require('../middleware/auth');

const NS = ['checks', 'tareas', 'sem', 'posts', 'cfg'];
const KEY_RE = /^[A-Za-z0-9_\-]{1,120}$/;

const ready = db.query(`
  CREATE TABLE IF NOT EXISTS mkt_state (
    ns         VARCHAR(16)  NOT NULL,
    k          VARCHAR(120) NOT NULL,
    v          MEDIUMTEXT,
    updated_by VARCHAR(200) DEFAULT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (ns, k)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
`).then(async () => {
  // Primera vez: trae lo que ya se había marcado en el tablero anterior (videos grabados en Medellín)
  const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM mkt_state');
  // Las cuentas de marketing no son clientas: así no les llegan los recordatorios de Vic (agua, comidas, pesaje)
  const emails = (process.env.MARKETING_EMAILS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  // Asegura que el rol 'marketing' sea válido en el ENUM antes de asignarlo (si no, "Data truncated for column 'role'").
  await db.query(`ALTER TABLE users MODIFY COLUMN role ENUM('client','trainer','marketing') NOT NULL DEFAULT 'client'`).catch(() => {});
  if (emails.length) await db.query(`UPDATE users SET role = 'marketing' WHERE role = 'client' AND LOWER(email) IN (?)`, [emails]);
  if (n > 0) return;
  const seed = require('../data/marketing-seed.json');
  for (const [ns, obj] of Object.entries(seed)) {
    for (const [k, v] of Object.entries(obj)) {
      await db.query('INSERT IGNORE INTO mkt_state (ns, k, v, updated_by) VALUES (?, ?, ?, ?)', [ns, k, JSON.stringify(v), 'importado']);
    }
  }
  console.log('[marketing] tablero inicializado con los datos anteriores');
}).catch(e => console.error('[marketing] no se pudo preparar mkt_state:', e.message));

function allowed(user) {
  if (!user) return false;
  if (user.role === 'trainer') return true;
  const list = (process.env.MARKETING_EMAILS || '')
    .split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  return list.includes(String(user.email || '').toLowerCase());
}

// Exportación de SOLO LECTURA del estado del tablero, protegida con un token
// compartido (TABLERO_EXPORT_TOKEN). La usa una GitHub Action para copiar el
// estado al repo y que el asistente de marketing lo pueda leer. NO requiere
// sesión de usuario, pero SOLO devuelve el estado del tablero (sem/posts/tareas/
// cfg) — nunca datos de clientas (la tabla mkt_state no los tiene). Va ANTES del
// middleware de sesión para no exigir login, pero exige el token.
router.get('/export', async (req, res) => {
  const expected = process.env.TABLERO_EXPORT_TOKEN;
  const got = req.get('X-Export-Token') || req.query.token || '';
  // Si no hay token configurado, o no coincide, respondemos 404 (no revelamos nada).
  if (!expected || got !== expected) return res.status(404).json({ error: 'No encontrado' });
  try {
    await ready;
    const [rows] = await db.query('SELECT ns, k, v FROM mkt_state');
    const state = Object.fromEntries(NS.map(n => [n, {}]));
    for (const r of rows) {
      if (!state[r.ns]) continue;
      try { state[r.ns][r.k] = JSON.parse(r.v); } catch { /* fila dañada: se ignora */ }
    }
    res.set('Cache-Control', 'no-store');
    res.json({ exported_at: new Date().toISOString(), state });
  } catch (e) {
    console.error('[marketing/export]', e.message);
    res.status(500).json({ error: 'Error' });
  }
});

router.use(requireAuth, (req, res, next) =>
  allowed(req.user) ? next() : res.status(403).json({ error: 'Sin acceso al tablero' }));

// Todo el estado del tablero
router.get('/state', async (req, res) => {
  await ready;
  const [rows] = await db.query('SELECT ns, k, v FROM mkt_state');
  const state = Object.fromEntries(NS.map(n => [n, {}]));
  for (const r of rows) {
    if (!state[r.ns]) continue;
    try { state[r.ns][r.k] = JSON.parse(r.v); } catch { /* fila dañada: se ignora */ }
  }
  res.set('Cache-Control', 'no-store');
  res.json({ me: { name: req.user.name, email: req.user.email, role: req.user.role }, state });
});

// Guardar un valor
router.put('/state/:ns/:k', async (req, res) => {
  const { ns, k } = req.params;
  if (!NS.includes(ns) || !KEY_RE.test(k)) return res.status(400).json({ error: 'Clave inválida' });
  const v = JSON.stringify(req.body ? (req.body.value ?? null) : null);
  if (v.length > 20000) return res.status(413).json({ error: 'Valor demasiado grande' });
  await ready;
  await db.query(
    `INSERT INTO mkt_state (ns, k, v, updated_by) VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE v = VALUES(v), updated_by = VALUES(updated_by)`,
    [ns, k, v, req.user.name || req.user.email]
  );
  res.json({ ok: true });
});

module.exports = router;
