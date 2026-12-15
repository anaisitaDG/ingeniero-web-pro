import React, { useRef, useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import Avatar from '../../components/Avatar';

// Modal para que Lorena cree/cambie su contraseña (para entrar sin link y para el tablero)
function TrainerPasswordModal({ onClose }) {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  async function save(e) {
    e.preventDefault();
    if (pw !== pw2) { setMsg('Las contraseñas no coinciden'); return; }
    if (pw.length < 6) { setMsg('Mínimo 6 caracteres'); return; }
    setSaving(true);
    try {
      const r = await api.auth.setPassword(pw);
      if (r.error) throw new Error(r.error);
      setMsg('✅ Contraseña guardada. Ya puedes entrar con tu correo y esta contraseña (también en el tablero).');
      setPw(''); setPw2('');
    } catch (err) { setMsg(err.message); }
    finally { setSaving(false); }
  }

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div onClick={e => e.stopPropagation()} className="card" style={{ maxWidth: 380, width: '100%' }}>
        <p style={{ fontWeight: 800, marginBottom: 6, fontSize: 16 }}>🔑 Tu contraseña</p>
        <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 14 }}>
          Crea una contraseña para entrar con tu correo sin el link del correo — y para abrir el tablero de marketing.
        </p>
        <form onSubmit={save}>
          <input className="input" type="password" autoComplete="new-password" placeholder="Nueva contraseña" value={pw}
            onChange={e => setPw(e.target.value)} style={{ marginBottom: 10 }} />
          <input className="input" type="password" autoComplete="new-password" placeholder="Repite la contraseña" value={pw2}
            onChange={e => setPw2(e.target.value)} style={{ marginBottom: 12 }} />
          {msg && <p style={{ fontSize: 13, marginBottom: 10, color: msg.startsWith('✅') ? 'var(--green)' : 'var(--coral)' }}>{msg}</p>}
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn-primary" type="submit" disabled={saving} style={{ flex: 1, justifyContent: 'center' }}>
              {saving ? <span className="spinner" /> : 'Guardar'}
            </button>
            <button type="button" className="btn-ghost" onClick={onClose} style={{ flex: 1, justifyContent: 'center' }}>Cerrar</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function TrainerLayout() {
  const { user, logout, setUser } = useAuth();
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);

  async function pickAvatar(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('avatar', file);
      const res = await api.profile.uploadAvatar(fd);
      if (res.error) throw new Error(res.error);
      setUser(u => ({ ...u, avatar_url: res.avatar_url }));
    } catch (err) {
      alert(err.message || 'No se pudo subir la foto');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  const navLinkStyle = ({ isActive }) => ({
    padding: '6px 14px', borderRadius: 8, fontWeight: 700, fontSize: 13,
    background: isActive ? 'var(--coral)' : 'transparent',
    color: isActive ? '#fff' : 'var(--muted)',
    textDecoration: 'none',
    whiteSpace: 'nowrap',
  });

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <header style={{ background: 'var(--card)', borderBottom: '1px solid var(--border)', padding: '12px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, zIndex: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <rect width="32" height="32" rx="10" fill="#C49A46" />
              <text x="50%" y="57%" dominantBaseline="middle" textAnchor="middle" fill="white" fontSize="16" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif">L</text>
            </svg>
            <div>
              <p style={{ fontWeight: 800, fontSize: 15 }}>Lovic</p>
              <p style={{ fontSize: 12, color: 'var(--muted)' }}>{user?.name}</p>
            </div>
          </div>
          <nav style={{ display: 'flex', gap: 4, marginLeft: 8 }}>
            <NavLink to="/trainer" end style={navLinkStyle}>👥 Clientes</NavLink>
            <NavLink to="/trainer/library" style={navLinkStyle}>📚 Ejercicios</NavLink>
            <NavLink to="/trainer/meal-library" style={navLinkStyle}>🍽️ Comidas</NavLink>
            <NavLink to="/trainer/billing" style={navLinkStyle}>💰 Ingresos</NavLink>
            <a href="/tablero/index.html" style={navLinkStyle({ isActive: false })}>📊 Marketing</a>
          </nav>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={() => fileRef.current?.click()} disabled={busy} title="Cambiar foto de perfil"
            style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', lineHeight: 0, opacity: busy ? 0.5 : 1 }}>
            <Avatar user={user} size={32} />
          </button>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={pickAvatar} />
          <button className="btn-ghost" onClick={() => setShowPw(true)} style={{ fontSize: 13 }} title="Crear o cambiar tu contraseña">🔑 Contraseña</button>
          <button className="btn-ghost" onClick={() => { logout(); navigate('/login'); }} style={{ fontSize: 13 }}>Salir</button>
        </div>
      </header>

      {showPw && <TrainerPasswordModal onClose={() => setShowPw(false)} />}

      <main style={{ maxWidth: 900, margin: '0 auto', padding: '24px 20px' }}>
        <Outlet />
      </main>
    </div>
  );
}
