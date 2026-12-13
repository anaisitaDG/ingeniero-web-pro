import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { AreaChart, Area, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import PhotoCompareView from '../../components/PhotoCompare';
import Avatar from '../../components/Avatar';
import NutritionByType from './NutritionByType';
import NutritionAdherence from './NutritionAdherence';

const API_BASE = process.env.REACT_APP_API_URL || '/api';
function fmtDate(str, opts = { day: 'numeric', month: 'short' }) {
  if (!str) return '';
  const [y, m, d] = str.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es', opts);
}
function photoUrl(p, w) {
  if (!p) return '';
  if (p.startsWith('http')) return p;
  return `${API_BASE}/progress-photos/img?f=${encodeURIComponent(p.split('/').pop())}${w ? `&w=${w}` : ''}&t=${localStorage.getItem('lovic_token') || ''}`;
}


const EMPTY_EXERCISE = () => ({ _key: Math.random(), name: '', youtube_url: '', sets: 3, reps: '10', weight_kg: '', tracking_type: 'reps' });
const EMPTY_DAY = () => ({ _key: Math.random(), day_name: '', day_type: '', warmup_type: '', warmup_duration: '', cardio_type: '', cardio_duration: '', exercises: [EMPTY_EXERCISE()] });

export default function ClientDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData]         = useState(null);
  const [loading, setLoading]   = useState(true);
  const [tab, setTab]           = useState('overview');
  const [inviting, setInviting] = useState(false);
  const [sendingPush, setSendingPush] = useState(false);
  const [bioFiles, setBioFiles] = useState([]);
  const [bioDate, setBioDate]   = useState(new Date().toISOString().slice(0, 10));
  const [bioUploading, setBioUploading] = useState(false);
  const [targets, setTargets]   = useState({ calorie_target: '', protein_target_g: '', carbs_target_g: '', fat_target_g: '' });
  const [birthDate, setBirthDate] = useState('');
  const [savingBd, setSavingBd]   = useState(false);
  const [bdMsg, setBdMsg]         = useState('');
  const [savingTargets, setSavingTargets] = useState(false);

  // Comparación de fotos de progreso
  const [photoSelected, setPhotoSelected] = useState([]); // ids de registros
  const [photoComparing, setPhotoComparing] = useState(false);

  // Workout builder state
  const [workoutDays, setWorkoutDays]     = useState([EMPTY_DAY()]);
  const [originalDayCount, setOriginalDayCount] = useState(0);
  const [workoutLoading, setWorkoutLoading] = useState(false);
  const [savingWorkout, setSavingWorkout]   = useState(false);
  const [durationDays, setDurationDays]     = useState('');
  const [startDate, setStartDate]           = useState(new Date().toISOString().slice(0, 10));
  const [activePlanId, setActivePlanId]     = useState(null);
  const [sendingRoutineEmail, setSendingRoutineEmail] = useState(false);
  const [routineEmailMsg, setRoutineEmailMsg] = useState('');
  const [planName, setPlanName]             = useState('');   // etiqueta de la rutina (ej. "Agosto")
  const [creatingNew, setCreatingNew]       = useState(false); // armando una rutina nueva (editor en blanco)
  const [collapsedDays, setCollapsedDays]   = useState({});   // acordeón: { [day._key]: true } = plegado
  const dragEx = useRef(null);   // { di, ei } del ejercicio que se arrastra
  const [dragOver, setDragOver] = useState(null); // ejercicio destino resaltado
  const [workoutPlans, setWorkoutPlans]     = useState([]);   // rutinas activa + archivadas
  const [viewingSummary, setViewingSummary] = useState(null); // resumen del mes de una rutina
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [viewingPlan, setViewingPlan]       = useState(null); // detalle de ejercicios (dentro del resumen)

  // Library picker
  const [library, setLibrary]           = useState(null);
  const [pickerTarget, setPickerTarget] = useState(null); // { dayIdx, exIdx }
  const [libSearch, setLibSearch]       = useState('');

  // Nutrition (text) state
  const [manualNutrition, setManualNutrition] = useState('');
  const [savingNutrition, setSavingNutrition] = useState(false);
  const [genRoutineLoading, setGenRoutineLoading] = useState(false);
  const [routinePrompt, setRoutinePrompt]         = useState('');
  const [sendingSummary, setSendingSummary]       = useState(false);

  // Photo upload state (trainer uploading for client)
  const ANGLES = [{ key: 'frente', label: 'Frente', icon: '🧍' }, { key: 'espalda', label: 'Espalda', icon: '🔄' }, { key: 'perfil', label: 'Perfil', icon: '↔️' }];
  const [photoFiles, setPhotoFiles]   = useState({ frente: null, espalda: null, perfil: null });
  const [photoPreviews, setPhotoPreviews] = useState({ frente: null, espalda: null, perfil: null });
  const [photoNote, setPhotoNote]     = useState('');
  const [photoDate, setPhotoDate]     = useState(new Date().toISOString().slice(0, 10));
  const [photoUploading, setPhotoUploading] = useState(false);

  // New tabs state
  const [progress, setProgress]         = useState(null);
  const [adherenceDetail, setAdherence] = useState(null);
  const [lightbox, setLightbox]         = useState(null);
  const [workoutLogs, setWorkoutLogs]   = useState(null);
  const [logsView, setLogsView]         = useState('ciclo');
  const [cycleSummary, setCycleSummary] = useState(null);
  const [nutritionInsights, setNutritionInsights] = useState(null);
  const [notes, setNotes]               = useState('');
  const [savingNotes, setSavingNotes]   = useState(false);
  const [billing, setBilling]           = useState({ monthly_fee: '', next_payment_date: '', notes: '' });
  const [savingBilling, setSavingBilling] = useState(false);
  const [saveMsg, setSaveMsg]           = useState('');

  const [nutritionSubTab, setNutritionSubTab] = useState('planner'); // 'planner' | 'text'

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await api.trainer.client(id);
      setData(d);
      if (d.nutrition_plan?.content) setManualNutrition(d.nutrition_plan.content);
      setTargets({
        calorie_target:   d.user?.calorie_target   || '',
        protein_target_g: d.user?.protein_target_g || '',
        carbs_target_g:   d.user?.carbs_target_g   || '',
        fat_target_g:     d.user?.fat_target_g      || '',
      });
      setBirthDate(d.questionnaire?.birth_date ? String(d.questionnaire.birth_date).slice(0, 10) : '');
    } catch (e) {
      setSaveMsg('❌ ' + e.message);
    } finally { setLoading(false); }
  }, [id]);

  const loadWorkout = useCallback(async () => {
    setWorkoutLoading(true);
    try {
      const res = await api.trainer.getWorkout(id);
      if (res.plan) {
        setActivePlanId(res.plan.id || null);
        setPlanName(res.plan.name || '');
        setDurationDays(res.plan.duration_days || '');
        setStartDate(res.plan.start_date ? res.plan.start_date.slice(0, 10) : new Date().toISOString().slice(0, 10));
      }
      if (res.plan?.days?.length > 0) {
        setOriginalDayCount(res.plan.days.length);
        const loaded = res.plan.days.map(d => ({
          _key: Math.random(),
          id: d.id || null,
          day_name: d.day_name,
          day_type: d.day_type || '',
          warmup_type: d.warmup_type || '',
          warmup_duration: d.warmup_duration || '',
          cardio_type: d.cardio_type || '',
          cardio_duration: d.cardio_duration || '',
          exercises: d.exercises.map(e => ({
            _key: Math.random(),
            id: e.id || null,
            name: e.name,
            youtube_url: e.youtube_url || '',
            sets: e.sets,
            reps: e.reps,
            weight_kg: e.weight_kg || '',
            tracking_type: e.tracking_type === 'time' ? 'time' : 'reps',
            library_exercise_id: e.library_exercise_id || null,
          })),
        }));
        setWorkoutDays(loaded);
        // Arrancan plegados para ver todos los días de un vistazo
        const collapsed = {}; loaded.forEach(d => { collapsed[d._key] = true; });
        setCollapsedDays(collapsed);
      }
    } catch (e) {
      console.error('loadWorkout error:', e.message);
    } finally { setWorkoutLoading(false); }
  }, [id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (tab === 'routine') { loadWorkout(); loadWorkoutPlans(); } }, [tab, loadWorkout]); // eslint-disable-line
  useEffect(() => {
    if (tab === 'progreso') api.trainer.getProgress(id).then(setProgress).catch(console.error);
    if (tab === 'adherencia') api.trainer.getAdherence(id).then(d => setAdherence(d.days)).catch(console.error);
    if (tab === 'logs') {
      api.trainer.getWorkoutLogs(id).then(d => setWorkoutLogs(d)).catch(console.error);
      api.trainer.getCycleSummary(id).then(d => setCycleSummary(d)).catch(console.error);
    }
    if (tab === 'notas') api.trainer.getNotes(id).then(d => setNotes(d.notes || '')).catch(console.error);
    if (tab === 'nutrition') api.trainer.getNutritionInsights(id).then(setNutritionInsights).catch(() => setNutritionInsights(null));
    if (tab === 'facturacion') api.trainer.getBilling().then(res => {
      const c = (res.clients || []).find(c => String(c.id) === String(id));
      if (c) setBilling({ monthly_fee: c.monthly_fee != null ? String(c.monthly_fee) : '', next_payment_date: c.next_payment_date ? String(c.next_payment_date).slice(0, 10) : '', notes: c.notes || '' });
    }).catch(console.error);
  }, [tab, id]); // eslint-disable-line

  async function saveTargets() {
    setSavingTargets(true);
    try {
      await api.trainer.setTargets(id, {
        calorie_target:   targets.calorie_target   ? Number(targets.calorie_target)   : null,
        protein_target_g: targets.protein_target_g ? Number(targets.protein_target_g) : null,
        carbs_target_g:   targets.carbs_target_g   ? Number(targets.carbs_target_g)   : null,
        fat_target_g:     targets.fat_target_g      ? Number(targets.fat_target_g)     : null,
      });
      setSaveMsg('✅ Metas guardadas'); setTimeout(() => setSaveMsg(''), 3000);
    } catch(e) { setSaveMsg('❌ ' + e.message); setTimeout(() => setSaveMsg(''), 4000); }
    finally { setSavingTargets(false); }
  }

  function buildDays() {
    return workoutDays
      .filter(d => d.day_name.trim())
      .map(d => ({
        day_id: d.id || null,
        day_name: d.day_name,
        day_type: d.day_type || null,
        warmup_type: d.warmup_type || null,
        warmup_duration: d.warmup_duration ? Number(d.warmup_duration) : null,
        cardio_type: d.cardio_type || null,
        cardio_duration: d.cardio_duration ? Number(d.cardio_duration) : null,
        exercises: d.exercises
          .filter(e => e.name.trim())
          .map(e => ({
            exercise_id: e.id || null,
            name: e.name,
            youtube_url: e.youtube_url || null,
            sets: Number(e.sets) || 3,
            reps: e.reps || '10',
            weight_kg: e.weight_kg ? Number(e.weight_kg) : null,
            tracking_type: e.tracking_type === 'time' ? 'time' : 'reps',
            library_exercise_id: e.library_exercise_id || null,
          })),
      }));
  }

  async function saveWorkout() {
    const days = buildDays();
    if (days.length === 0) { setSaveMsg('❌ Agrega al menos un día con ejercicios'); setTimeout(() => setSaveMsg(''), 3000); return; }
    if (originalDayCount > 0 && days.length < originalDayCount) {
      const ok = window.confirm(`⚠️ El plan actual tiene ${originalDayCount} días pero vas a guardar solo ${days.length}. Los días sin nombre se eliminarán. ¿Continuar?`);
      if (!ok) return;
    }
    setSavingWorkout(true);
    try { await api.trainer.saveWorkout(id, days, durationDays ? Number(durationDays) : null, startDate || null, activePlanId, planName.trim() || null); setSaveMsg('✅ Plan guardado'); setTimeout(() => setSaveMsg(''), 3000); }
    catch (e) { setSaveMsg('❌ ' + e.message); setTimeout(() => setSaveMsg(''), 4000); }
    finally { setSavingWorkout(false); }
  }

  // Reenvía por correo la rutina ACTIVA a la clienta (respaldo que puede guardar).
  async function sendRoutineByEmail() {
    setSendingRoutineEmail(true); setRoutineEmailMsg('');
    try {
      await api.trainer.sendRoutineEmail(id);
      setRoutineEmailMsg('✅ Rutina enviada al correo de la clienta');
      setTimeout(() => setRoutineEmailMsg(''), 4000);
    } catch (e) {
      setRoutineEmailMsg('❌ ' + e.message);
      setTimeout(() => setRoutineEmailMsg(''), 5000);
    } finally { setSendingRoutineEmail(false); }
  }

  // Paso 1: limpia el editor para armar la rutina nueva desde cero (la actual sigue activa)
  function startNewRoutine() {
    const ok = window.confirm('Se limpiará el editor para que armes la rutina nueva desde cero.\n\nLa rutina actual sigue activa hasta que guardes la nueva. ¿Empezar?');
    if (!ok) return;
    setCreatingNew(true);
    setWorkoutDays([EMPTY_DAY()]);
    setOriginalDayCount(0);
    setDurationDays('');
    const month = new Date().toLocaleDateString('es', { month: 'long', year: 'numeric' });
    setPlanName(month.charAt(0).toUpperCase() + month.slice(1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setSaveMsg('📝 Editor en blanco: arma la rutina y dale "Crear y activar" abajo.');
    setTimeout(() => setSaveMsg(''), 5000);
  }

  function cancelNewRoutine() {
    setCreatingNew(false);
    loadWorkout(); // recarga la rutina actual
  }

  // Paso 2: archiva la rutina actual y activa la nueva (lo que está en el editor)
  async function newMonthlyWorkout() {
    const days = buildDays();
    if (days.length === 0) { setSaveMsg('❌ Arma primero la rutina nueva (al menos un día con ejercicios)'); setTimeout(() => setSaveMsg(''), 3500); return; }
    const ok = window.confirm('Se archivará la rutina actual (queda en el historial, no se borra) y esta pasará a ser la rutina activa del cliente.\n\n¿Crear la nueva rutina?');
    if (!ok) return;
    setSavingWorkout(true);
    try {
      const monthGuess = new Date(startDate || Date.now()).toLocaleDateString('es', { month: 'long', year: 'numeric' });
      const finalName = planName.trim() || monthGuess.charAt(0).toUpperCase() + monthGuess.slice(1);
      await api.trainer.newWorkout(id, days, durationDays ? Number(durationDays) : null, startDate || null, finalName);
      setSaveMsg('✅ Nueva rutina activa. La anterior quedó archivada.');
      setTimeout(() => setSaveMsg(''), 4000);
      setCreatingNew(false);
      await load();
      loadWorkoutPlans();
    } catch (e) { setSaveMsg('❌ ' + e.message); setTimeout(() => setSaveMsg(''), 4000); }
    finally { setSavingWorkout(false); }
  }

  async function loadWorkoutPlans() {
    try { const r = await api.trainer.getWorkoutPlans(id); setWorkoutPlans(r.plans || []); } catch { /* ignore */ }
  }

  async function saveNutrition() {
    setSavingNutrition(true);
    try { await api.trainer.saveNutrition(id, manualNutrition); await load(); setSaveMsg('✅ Plan guardado'); setTimeout(() => setSaveMsg(''), 3000); }
    catch (e) { setSaveMsg('❌ ' + e.message); setTimeout(() => setSaveMsg(''), 4000); }
    finally { setSavingNutrition(false); }
  }

  async function genRoutine() {
    setGenRoutineLoading(true);
    try {
      await api.trainer.genRoutine(id, routinePrompt || undefined);
      await loadWorkout();
      setSaveMsg('✅ Rutina generada con IA');
      setTimeout(() => setSaveMsg(''), 3000);
    } catch (e) { setSaveMsg('❌ ' + e.message); setTimeout(() => setSaveMsg(''), 4000); }
    finally { setGenRoutineLoading(false); }
  }

  async function sendWeeklySummary() {
    setSendingSummary(true);
    try {
      await api.trainer.weeklySummary();
      setSaveMsg('✅ Resumen semanal enviado a todos los clientes');
      setTimeout(() => setSaveMsg(''), 4000);
    } catch (e) { setSaveMsg('❌ ' + e.message); setTimeout(() => setSaveMsg(''), 4000); }
    finally { setSendingSummary(false); }
  }

  async function sendInvite() {
    setInviting(true);
    try { await api.trainer.invite(id); setSaveMsg('✅ Invitación enviada'); setTimeout(() => setSaveMsg(''), 3000); }
    catch (e) { setSaveMsg('❌ ' + e.message); setTimeout(() => setSaveMsg(''), 4000); }
    finally { setInviting(false); }
  }

  async function sendReminder() {
    setSendingPush(true);
    try {
      const res = await api.push.sendToClient(id, '¡Hola! 💪', `Lorena te envía un recordatorio. ¡No olvides registrar tu entrenamiento de hoy!`);
      if (res.error) throw new Error(res.error);
      setSaveMsg('✅ Recordatorio enviado');
    } catch (e) {
      setSaveMsg('❌ ' + (e.message === 'El cliente no tiene notificaciones activas' ? 'El cliente no tiene notificaciones activadas en su dispositivo' : e.message));
    }
    setTimeout(() => setSaveMsg(''), 4000);
    setSendingPush(false);
  }

  async function uploadBio() {
    if (!bioFiles.length) return;
    setBioUploading(true);
    const fd = new FormData();
    bioFiles.forEach(f => fd.append('image', f));
    fd.append('user_id', id);
    if (bioDate) fd.append('logged_at', bioDate);
    try {
      const res = await api.bioimpedance.upload(fd, id);
      if (res.error) throw new Error(res.error);
      await load();
      setBioFiles([]);
      setBioDate(new Date().toISOString().slice(0, 10));
      setTab('bio');
      alert('Bioimpedancia guardada');
    } catch (e) { alert(e.message); }
    finally { setBioUploading(false); }
  }

  async function deleteClient() {
    if (!window.confirm(`¿Eliminar a ${data?.user?.name}? Esta acción es irreversible y borrará todos sus datos.`)) return;
    try {
      const res = await api.trainer.deleteClient(id);
      if (res.error) throw new Error(res.error);
      navigate('/trainer');
    } catch (e) { alert(e.message); }
  }

  async function deleteBio(bioId) {
    if (!window.confirm('¿Eliminar este registro?')) return;
    try {
      const res = await api.bioimpedance.delete(bioId);
      if (res.error) throw new Error(res.error);
      await load();
    } catch (e) { alert(e.message); }
  }

  // Day helpers
  function toggleDay(key) { setCollapsedDays(c => ({ ...c, [key]: !c[key] })); }
  function addDay() {
    const nd = EMPTY_DAY();
    setWorkoutDays(d => [...d, nd]);
    setCollapsedDays(c => ({ ...c, [nd._key]: false })); // día nuevo abierto para editarlo
  }
  function removeDay(idx) { setWorkoutDays(d => d.filter((_, i) => i !== idx)); }
  function updateDay(idx, field, val) {
    setWorkoutDays(d => d.map((day, i) => i === idx ? { ...day, [field]: val } : day));
  }
  async function suggestName(dayIdx) {
    const names = workoutDays[dayIdx].exercises.map(e => e.name).filter(Boolean);
    if (names.length === 0) return alert('Agrega ejercicios primero');
    updateDay(dayIdx, 'suggesting', true);
    try {
      const res = await api.trainer.suggestDayName(names);
      updateDay(dayIdx, 'day_name', res.name);
    } catch(e) { alert(e.message); }
    finally { updateDay(dayIdx, 'suggesting', false); }
  }
  function addExercise(dayIdx) {
    setWorkoutDays(d => d.map((day, i) => i === dayIdx ? { ...day, exercises: [...day.exercises, EMPTY_EXERCISE()] } : day));
  }
  function removeExercise(dayIdx, exIdx) {
    setWorkoutDays(d => d.map((day, i) => i === dayIdx ? { ...day, exercises: day.exercises.filter((_, j) => j !== exIdx) } : day));
  }
  // Reordenar ejercicios dentro de un día (arrastrar o flechas)
  function moveExercise(dayIdx, from, to) {
    if (from === to || to < 0) return;
    setWorkoutDays(d => d.map((day, i) => {
      if (i !== dayIdx) return day;
      const arr = [...day.exercises];
      if (to >= arr.length) return day;
      const [moved] = arr.splice(from, 1);
      arr.splice(to, 0, moved);
      return { ...day, exercises: arr };
    }));
  }
  function updateExercise(dayIdx, exIdx, field, val) {
    setWorkoutDays(d => d.map((day, i) => i !== dayIdx ? day : {
      ...day,
      exercises: day.exercises.map((ex, j) => j === exIdx ? { ...ex, [field]: val } : ex),
    }));
  }

  async function openLibraryPicker(dayIdx, exIdx) {
    setPickerTarget({ dayIdx, exIdx });
    setLibSearch('');
    if (!library) {
      try {
        const res = await api.trainer.getLibrary();
        setLibrary(res.exercises || []);
      } catch (e) {
        console.error('Error cargando biblioteca:', e.message);
        setLibrary([]);
      }
    }
  }

  function pickFromLibrary(ex) {
    const { dayIdx, exIdx } = pickerTarget;
    setWorkoutDays(d => d.map((day, i) => i !== dayIdx ? day : {
      ...day,
      exercises: day.exercises.map((e, j) => j !== exIdx ? e : {
        ...e,
        name: ex.name,
        youtube_url: ex.youtube_url || '',
        library_exercise_id: ex.id,
      }),
    }));
    setPickerTarget(null);
  }

  if (loading) return <div style={{ textAlign: 'center', padding: 64 }}><div className="spinner" style={{ borderTopColor: 'var(--coral)', borderColor: 'var(--border)', width: 36, height: 36 }} /></div>;
  if (!data) return <div className="empty-state"><div className="icon">❌</div><p>Cliente no encontrado</p></div>;

  const { user, questionnaire: q, measurements, bioimpedance, nutrition_plan, adherence } = data;

  const tabs = [
    { key: 'overview',   label: 'Resumen' },
    { key: 'profile',    label: '📋 Perfil' },
    { key: 'routine',    label: '💪 Rutina' },
    { key: 'nutrition',  label: '🥗 Nutrición' },
    { key: 'bio',        label: '📊 Bio' },
    { key: 'progreso',   label: '📈 Progreso' },
    { key: 'adherencia', label: '🗓 Adherencia' },
    { key: 'logs',       label: '🏋️ Registros' },
    { key: 'notas',      label: '📓 Notas' },
    { key: 'facturacion', label: '💰 Facturación' },
  ];

  return (
    <>
    <div>
      <button className="btn-ghost" onClick={() => navigate('/trainer')} style={{ marginBottom: 16, padding: '8px 0', fontSize: 14 }}>← Volver</button>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <Avatar user={user} size={56} />
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800 }}>{user.name}</h1>
            <p style={{ color: 'var(--muted)', fontSize: 14 }}>{user.email}</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn-primary" onClick={sendReminder} disabled={sendingPush} title="Enviar recordatorio push" style={{ padding: '10px 14px', fontSize: 16, background: 'var(--coral)' }}>
            {sendingPush ? <span className="spinner" /> : '🔔'}
          </button>
          <button className="btn-primary" onClick={sendInvite} disabled={inviting} style={{ padding: '10px 18px', fontSize: 14, background: 'var(--gold)' }}>
            {inviting ? <span className="spinner" /> : '✉️ Invitar'}
          </button>
          <button onClick={deleteClient} title="Eliminar cliente" style={{ padding: '10px 14px', fontSize: 18, background: 'none', border: '1px solid var(--border)', borderRadius: 12, cursor: 'pointer', color: '#dc2626' }}>
            🗑
          </button>
        </div>
      </div>

      {/* Tabs — two rows */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 24 }}>
        {tabs.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)} style={{
            padding: '8px 14px', borderRadius: 10, fontWeight: 700, fontSize: 13, border: 'none', whiteSpace: 'nowrap',
            background: tab === t.key ? 'var(--coral)' : 'var(--card)',
            color: tab === t.key ? '#fff' : 'var(--muted)',
            boxShadow: 'var(--shadow)', cursor: 'pointer',
          }}>{t.label}</button>
        ))}
      </div>

      {/* Save message banner */}
      {saveMsg && (
        <div style={{ marginBottom: 16, padding: '10px 16px', borderRadius: 12, background: saveMsg.startsWith('✅') ? '#dcfce7' : '#fee2e2', color: saveMsg.startsWith('✅') ? '#15803d' : '#dc2626', fontWeight: 700, fontSize: 14 }}>
          {saveMsg}
        </div>
      )}

      {/* Overview */}
      {tab === 'overview' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>

          {/* Measurements — full width, on top */}
          {measurements[0] && (
            <div style={{ gridColumn: '1 / -1', background: 'linear-gradient(135deg, #FF6B6B 0%, #FF8E53 100%)', borderRadius: 16, padding: '20px 24px', color: '#fff' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <p style={{ fontWeight: 800, fontSize: 16 }}>📏 Última medición</p>
                  <p style={{ fontSize: 13, opacity: 0.85, marginTop: 2 }}>
                    {new Date(measurements[0].logged_at).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                  </p>
                </div>
                {measurements.length > 1 && q?.weight_kg && measurements[0].weight_kg && (
                  <div style={{ background: 'rgba(255,255,255,0.2)', borderRadius: 12, padding: '8px 16px', textAlign: 'center' }}>
                    {(() => {
                      const diff = Number(measurements[0].weight_kg) - Number(q.weight_kg);
                      const lost = diff < 0;
                      return <>
                        <p style={{ fontSize: 22, fontWeight: 800 }}>{lost ? '▼' : '▲'} {Math.abs(diff).toFixed(1)} kg</p>
                        <p style={{ fontSize: 12, opacity: 0.85 }}>desde el inicio</p>
                      </>;
                    })()}
                  </div>
                )}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10 }}>
                {[
                  { label: 'Peso', cur: measurements[0].weight_kg, prev: measurements[1]?.weight_kg, unit: 'kg' },
                  { label: 'Cintura', cur: measurements[0].waist_cm, prev: measurements[1]?.waist_cm, unit: 'cm' },
                  { label: 'Cadera', cur: measurements[0].hip_cm, prev: measurements[1]?.hip_cm, unit: 'cm' },
                  { label: 'Brazo', cur: measurements[0].arm_cm, prev: measurements[1]?.arm_cm, unit: 'cm' },
                  { label: 'Muslo', cur: measurements[0].thigh_cm, prev: measurements[1]?.thigh_cm, unit: 'cm' },
                  { label: 'Pecho', cur: measurements[0].chest_cm, prev: measurements[1]?.chest_cm, unit: 'cm' },
                  { label: 'Pantorrilla', cur: measurements[0].calf_cm, prev: measurements[1]?.calf_cm, unit: 'cm' },
                  { label: 'Antebrazo', cur: measurements[0].forearm_cm, prev: measurements[1]?.forearm_cm, unit: 'cm' },
                ].filter(m => m.cur).map(m => {
                  const diff = m.prev ? Number(m.cur) - Number(m.prev) : null;
                  const lost = diff !== null && diff < 0;
                  return (
                    <div key={m.label} style={{ background: 'rgba(255,255,255,0.15)', borderRadius: 10, padding: '10px 12px' }}>
                      <p style={{ fontSize: 11, opacity: 0.8, marginBottom: 4 }}>{m.label}</p>
                      <p style={{ fontWeight: 800, fontSize: 18 }}>{Number(m.cur).toFixed(1)} <span style={{ fontSize: 12, fontWeight: 400 }}>{m.unit}</span></p>
                      {diff !== null && Math.abs(diff) >= 0.1 && (
                        <p style={{ fontSize: 12, marginTop: 2, opacity: 0.9 }}>
                          {lost ? '▼' : '▲'} {Math.abs(diff).toFixed(1)} {m.unit}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="card">
            <p style={{ fontWeight: 700, marginBottom: 12 }}>📋 Datos básicos</p>
            <InfoRow label="Edad" value={q?.age} />
            <InfoRow label="Peso inicial" value={q?.weight_kg && `${q.weight_kg} kg`} />
            <InfoRow label="Talla" value={q?.height_cm && `${q.height_cm} cm`} />
            <InfoRow label="Ciudad" value={q?.city} />
            <InfoRow label="Objetivo" value={parseJson(q?.main_goal)} />
          </div>

          {adherence && adherence.total_days > 0 && (
            <div className="card">
              <p style={{ fontWeight: 700, marginBottom: 12 }}>📈 Adherencia 30 días</p>
              <InfoRow label="Entrenamientos" value={`${adherence.workout_days}/${adherence.total_days}`} />
              <InfoRow label="Dieta" value={`${adherence.diet_days}/${adherence.total_days}`} />
              <InfoRow label="% Workout" value={`${Math.round((adherence.workout_days/adherence.total_days)*100)}%`} />
            </div>
          )}

          <div className="card">
            <p style={{ fontWeight: 700, marginBottom: 12 }}>🎯 Metas nutricionales</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
              {[
                { key: 'calorie_target',   label: 'Calorías (kcal)', placeholder: 'Ej: 1800' },
                { key: 'protein_target_g', label: 'Proteína (g)',    placeholder: 'Ej: 150' },
                { key: 'carbs_target_g',   label: 'Carbos (g)',      placeholder: 'Ej: 200' },
                { key: 'fat_target_g',     label: 'Grasa (g)',       placeholder: 'Ej: 60' },
              ].map(f => (
                <div key={f.key}>
                  <label className="label">{f.label}</label>
                  <input className="input" type="number" placeholder={f.placeholder}
                    value={targets[f.key]}
                    onChange={e => setTargets(t => ({ ...t, [f.key]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
            <button className="btn-primary" onClick={saveTargets} disabled={savingTargets} style={{ width: '100%', justifyContent: 'center', background: 'var(--gold)' }}>
              {savingTargets ? <span className="spinner" /> : 'Guardar metas'}
            </button>
          </div>

          <div className="card">
            <p style={{ fontWeight: 700, marginBottom: 4 }}>🎂 Fecha de nacimiento</p>
            <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>Para la tarjeta especial cuando entrena el día de su cumpleaños.</p>
            <input className="input" type="date" max={new Date().toLocaleDateString('en-CA')}
              value={birthDate} onChange={e => setBirthDate(e.target.value)} style={{ marginBottom: 10 }} />
            <button className="btn-primary" disabled={savingBd} style={{ width: '100%', justifyContent: 'center', background: 'var(--gold)' }}
              onClick={async () => {
                setSavingBd(true); setBdMsg('');
                try { await api.trainer.saveBirthDate(id, birthDate || null); await load(); setBdMsg('✓ Guardado · edad actualizada'); setTimeout(() => setBdMsg(''), 2500); }
                catch (e) { setBdMsg('No se pudo guardar'); }
                finally { setSavingBd(false); }
              }}>
              {savingBd ? <span className="spinner" /> : 'Guardar cumpleaños'}
            </button>
            {bdMsg && <p style={{ textAlign: 'center', color: '#2D9B5A', fontWeight: 700, fontSize: 13, marginTop: 8 }}>{bdMsg}</p>}
          </div>

          {q && (
            <div className="card">
              <p style={{ fontWeight: 700, marginBottom: 12 }}>🏋️ Entrenamiento</p>
              <InfoRow label="Días/semana" value={q.training_days_week} />
              <InfoRow label="Experiencia" value={q.trained_before ? 'Sí' : 'No'} />
              <InfoRow label="Lesiones" value={q.has_injury ? q.injury_detail : 'No'} />
              <InfoRow label="Nivel energía" value={q.energy_level} />
            </div>
          )}
        </div>
      )}

      {/* Perfil */}
      {tab === 'profile' && (
        q ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
            <div className="card">
              <p style={{ fontWeight: 700, marginBottom: 12 }}>👤 Datos personales</p>
              <InfoRow label="Edad" value={q.age} />
              <InfoRow label="Ciudad" value={q.city} />
              <InfoRow label="Teléfono" value={q.phone} />
              <InfoRow label="Peso" value={q.weight_kg && `${q.weight_kg} kg`} />
              <InfoRow label="Talla" value={q.height_cm && `${q.height_cm} cm`} />
              <InfoRow label="Ocupación" value={q.occupation} />
            </div>
            <div className="card">
              <p style={{ fontWeight: 700, marginBottom: 12 }}>🎯 Objetivos</p>
              <InfoRow label="Objetivo" value={parseJson(q.main_goal)} />
              <InfoRow label="Plazo" value={q.goal_timeframe} />
              <InfoRow label="Motivación" value={q.motivation} />
              <InfoRow label="Compromiso" value={q.commitment_level && `${q.commitment_level}/10`} />
              <InfoRow label="Expectativas" value={q.expectations} />
              <InfoRow label="Obstáculos" value={q.obstacles} />
            </div>
            <div className="card">
              <p style={{ fontWeight: 700, marginBottom: 12 }}>🏋️ Entrenamiento</p>
              <InfoRow label="Días/semana" value={q.training_days_week} />
              <InfoRow label="Experiencia previa" value={q.trained_before ? 'Sí' : 'No'} />
              <InfoRow label="Detalle" value={q.training_detail} />
              <InfoRow label="Nivel de energía" value={q.energy_level} />
            </div>
            <div className="card">
              <p style={{ fontWeight: 700, marginBottom: 12 }}>🏥 Salud</p>
              <InfoRow label="Lesiones" value={q.has_injury ? (q.injury_detail || 'Sí') : 'No'} />
              <InfoRow label="Condiciones médicas" value={parseJson(q.medical_conditions) || (q.medical_detail ? q.medical_detail : null)} />
              <InfoRow label="Medicamentos" value={q.takes_medication ? (q.medication_detail || 'Sí') : 'No'} />
              <InfoRow label="Nivel de estrés" value={q.stress_level && `${q.stress_level}/10`} />
              <InfoRow label="Horas de sueño" value={q.sleep_hours} />
              <InfoRow label="Fuma" value={q.smokes != null ? (q.smokes ? (q.smoke_detail || 'Sí') : 'No') : null} />
              <InfoRow label="Alcohol" value={q.drinks_alcohol != null ? (q.drinks_alcohol ? (q.alcohol_detail || 'Sí') : 'No') : null} />
            </div>
            <div className="card">
              <p style={{ fontWeight: 700, marginBottom: 12 }}>🥗 Alimentación</p>
              <InfoRow label="Calidad dieta" value={q.diet_quality && `${q.diet_quality}/10`} />
              <InfoRow label="Comidas al día" value={q.meals_per_day} />
              <InfoRow label="Toma agua" value={q.drinks_water != null ? (q.drinks_water ? 'Sí' : 'No') : null} />
              <InfoRow label="Alergias" value={q.has_allergies ? (q.allergy_detail || 'Sí') : 'No'} />
              <InfoRow label="Alimentos a evitar" value={q.foods_to_avoid} />
              <InfoRow label="Tiempo de cocción" value={q.cooking_time} />
              <InfoRow label="¿Quién cocina?" value={q.meal_preparer} />
            </div>
            <div className="card">
              <p style={{ fontWeight: 700, marginBottom: 12 }}>📏 Medidas iniciales</p>
              <InfoRow label="Brazo" value={q.arm_cm && `${q.arm_cm} cm`} />
              <InfoRow label="Pecho" value={q.chest_cm && `${q.chest_cm} cm`} />
              <InfoRow label="Cintura" value={q.waist_cm && `${q.waist_cm} cm`} />
              <InfoRow label="Cadera" value={q.hip_cm && `${q.hip_cm} cm`} />
              <InfoRow label="Muslo" value={q.thigh_cm && `${q.thigh_cm} cm`} />
              <InfoRow label="Pantorrilla" value={q.calf_cm && `${q.calf_cm} cm`} />
              <InfoRow label="Antebrazo" value={q.forearm_cm && `${q.forearm_cm} cm`} />
              <InfoRow label="Notas" value={q.nutritional_notes} />
            </div>
          </div>
        ) : (
          <div className="empty-state"><div className="icon">📋</div><p>Este cliente aún no ha completado el cuestionario</p></div>
        )
      )}

      {/* Rutina — builder estructurado */}
      {tab === 'routine' && (
        workoutLoading ? (
          <div style={{ textAlign: 'center', padding: 40 }}><div className="spinner" style={{ borderTopColor: 'var(--coral)', borderColor: 'var(--border)', width: 28, height: 28 }} /></div>
        ) : (
          <div>
            {/* Nombre / etiqueta de la rutina */}
            <div className="card" style={{ marginBottom: 16, padding: '14px 16px' }}>
              <p style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>🏷️ Nombre de la rutina</p>
              <input className="input" placeholder="Ej: Agosto — Definición" value={planName}
                onChange={e => setPlanName(e.target.value)} />
              <p style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 6 }}>Sirve para identificarla en el historial. Si lo dejas vacío al crear una nueva, se nombra con el mes automáticamente.</p>
            </div>

            {/* Duración del plan */}
            <div className="card" style={{ marginBottom: 16, padding: '14px 16px' }}>
              <p style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>⏱ Duración del plan</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                {[{ d: 7, label: '1 semana' }, { d: 15, label: '15 días' }, { d: 30, label: '1 mes' }].map(({ d, label }) => {
                  const active = Number(durationDays) === d;
                  return (
                  <button key={d} onClick={() => setDurationDays(active ? '' : d)} style={{
                    padding: '16px 8px', borderRadius: 14, cursor: 'pointer', textAlign: 'center',
                    border: active ? '2px solid var(--coral)' : '2px solid var(--border)',
                    background: active ? 'var(--coral)' : 'var(--card)',
                    color: active ? '#fff' : 'var(--text)',
                    boxShadow: active ? '0 4px 12px rgba(255,107,107,0.28)' : 'none',
                    transition: 'all .15s',
                  }}>
                    <div style={{ fontSize: 18, fontWeight: 800, lineHeight: 1 }}>{label}</div>
                    <div style={{ fontSize: 11, marginTop: 4, opacity: active ? 0.9 : 0.55, fontWeight: 600 }}>{d} días</div>
                  </button>
                );})}
              </div>
              <div style={{ marginTop: 16 }}>
                <label className="label" style={{ marginBottom: 6 }}>📅 Fecha de inicio</label>
                <input className="input" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} style={{ maxWidth: 200 }} />
                {durationDays && startDate && (() => {
                  const end = new Date(startDate);
                  end.setDate(end.getDate() + Number(durationDays));
                  return <p style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 8 }}>El cliente verá un plan de <strong>{durationDays} días</strong> · vence el <strong>{end.toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })}</strong></p>;
                })()}
              </div>
            </div>

            {workoutDays.map((day, di) => {
              const collapsed = !!collapsedDays[day._key];
              return (
              <div key={day._key} className="card" style={{ marginBottom: 16 }}>
                {/* Day header — acordeón */}
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: collapsed ? 0 : 14 }}>
                  <button onClick={() => toggleDay(day._key)} title={collapsed ? 'Desplegar' : 'Plegar'} style={{
                    background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, color: 'var(--muted)',
                    padding: '4px 6px', flexShrink: 0, transform: collapsed ? 'rotate(-90deg)' : 'none', transition: 'transform .15s',
                  }}>▼</button>
                  {collapsed ? (
                    <div onClick={() => toggleDay(day._key)} style={{ flex: 1, cursor: 'pointer', minWidth: 0 }}>
                      <p style={{ fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {day.day_name || <span style={{ color: 'var(--muted)', fontWeight: 400 }}>Día sin nombre</span>}
                      </p>
                      <p style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                        {day.day_type === 'superior' ? '💪 Superior · ' : day.day_type === 'inferior' ? '🦵 Inferior · ' : day.day_type === 'descanso' ? '😴 Descanso · ' : ''}
                        {day.exercises.filter(e => e.name?.trim()).length} ejercicio{day.exercises.filter(e => e.name?.trim()).length !== 1 ? 's' : ''}
                        {day.warmup_type ? ' · 🔥 calent.' : ''}{day.cardio_type ? ' · 🏃 cardio' : ''}
                      </p>
                    </div>
                  ) : (
                    <input
                      className="input"
                      placeholder="Nombre del día (ej: Lunes — Pecho)"
                      value={day.day_name}
                      onChange={e => updateDay(di, 'day_name', e.target.value)}
                      style={{ flex: 1, fontWeight: 700 }}
                    />
                  )}
                  {!collapsed && (
                    <button onClick={() => suggestName(di)} disabled={day.suggesting} title="Sugerir nombre con IA" style={{
                      background: 'var(--coral-light)', border: 'none', borderRadius: 8, cursor: 'pointer',
                      padding: '8px 10px', fontSize: 13, fontWeight: 700, color: 'var(--coral)', flexShrink: 0,
                    }}>
                      {day.suggesting ? <span className="spinner" style={{ width: 14, height: 14 }} /> : '✨'}
                    </button>
                  )}
                  <button onClick={() => removeDay(di)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', color: 'var(--muted)', padding: '4px 8px', flexShrink: 0 }}>✕</button>
                </div>

                {!collapsed && (<>
                {/* Tipo de día — define qué nutrición ve la cliente */}
                <div style={{ marginBottom: 14 }}>
                  <label className="label" style={{ marginBottom: 6 }}>🍽️ Tipo de día (para la nutrición)</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {[['superior', '💪 Superior'], ['inferior', '🦵 Inferior'], ['descanso', '😴 Descanso']].map(([val, lbl]) => (
                      <button key={val} type="button" onClick={() => updateDay(di, 'day_type', day.day_type === val ? '' : val)} style={{
                        flex: 1, padding: '9px 4px', borderRadius: 10, fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                        border: day.day_type === val ? '2px solid var(--coral)' : '1px solid var(--border)',
                        background: day.day_type === val ? 'var(--coral-light)' : 'var(--card)',
                        color: day.day_type === val ? 'var(--coral)' : 'var(--muted)',
                      }}>{lbl}</button>
                    ))}
                  </div>
                </div>

                {/* Warmup & Cardio */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input type="checkbox" id={`warmup-${di}`} checked={!!day.warmup_type}
                      onChange={e => updateDay(di, 'warmup_type', e.target.checked ? 'si' : '')}
                      style={{ width: 18, height: 18, cursor: 'pointer' }} />
                    <label htmlFor={`warmup-${di}`} className="label" style={{ marginBottom: 0, cursor: 'pointer' }}>🔥 Incluir calentamiento</label>
                  </div>
                  <div>
                    <label className="label">Duración (min)</label>
                    <input className="input" type="number" min="1" max="60" placeholder="10" value={day.warmup_duration}
                      onChange={e => updateDay(di, 'warmup_duration', e.target.value)} disabled={!day.warmup_type} />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input type="checkbox" id={`cardio-${di}`} checked={!!day.cardio_type}
                      onChange={e => updateDay(di, 'cardio_type', e.target.checked ? 'si' : '')}
                      style={{ width: 18, height: 18, cursor: 'pointer' }} />
                    <label htmlFor={`cardio-${di}`} className="label" style={{ marginBottom: 0, cursor: 'pointer' }}>🏃 Incluir cardio al final</label>
                  </div>
                  <div>
                    <label className="label">Duración (min)</label>
                    <input className="input" type="number" min="1" max="120" placeholder="20" value={day.cardio_duration}
                      onChange={e => updateDay(di, 'cardio_duration', e.target.value)} disabled={!day.cardio_type} />
                  </div>
                </div>

                {/* Exercises */}
                {day.exercises.map((ex, ei) => (
                  <div key={ex._key}
                    onDragOver={e => { e.preventDefault(); if (dragOver !== `${di}-${ei}`) setDragOver(`${di}-${ei}`); }}
                    onDragLeave={() => setDragOver(null)}
                    onDrop={() => { if (dragEx.current && dragEx.current.di === di) moveExercise(di, dragEx.current.ei, ei); dragEx.current = null; setDragOver(null); }}
                    style={{ background: 'var(--bg)', borderRadius: 12, padding: 14, marginBottom: 10,
                      outline: dragOver === `${di}-${ei}` ? '2px dashed var(--coral)' : 'none' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span draggable
                          onDragStart={() => { dragEx.current = { di, ei }; }}
                          onDragEnd={() => { dragEx.current = null; setDragOver(null); }}
                          title="Arrastra para reordenar"
                          style={{ cursor: 'grab', color: 'var(--muted)', fontSize: 16, userSelect: 'none', lineHeight: 1 }}>⠿</span>
                        <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--coral)' }}>Ejercicio {ei + 1}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <button onClick={() => moveExercise(di, ei, ei - 1)} disabled={ei === 0} title="Subir"
                          style={{ background: 'none', border: 'none', fontSize: 14, cursor: ei === 0 ? 'default' : 'pointer', color: ei === 0 ? 'var(--border)' : 'var(--muted)', padding: '2px 4px' }}>▲</button>
                        <button onClick={() => moveExercise(di, ei, ei + 1)} disabled={ei === day.exercises.length - 1} title="Bajar"
                          style={{ background: 'none', border: 'none', fontSize: 14, cursor: ei === day.exercises.length - 1 ? 'default' : 'pointer', color: ei === day.exercises.length - 1 ? 'var(--border)' : 'var(--muted)', padding: '2px 4px' }}>▼</button>
                        {day.exercises.length > 1 && (
                          <button onClick={() => removeExercise(di, ei)} style={{ background: 'none', border: 'none', fontSize: 16, cursor: 'pointer', color: 'var(--muted)', marginLeft: 4 }}>✕</button>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                      <input
                        className="input"
                        placeholder="Nombre del ejercicio (ej: Sentadilla en Smith)"
                        value={ex.name}
                        onChange={e => updateExercise(di, ei, 'name', e.target.value)}
                        style={{ flex: 1 }}
                      />
                      <button
                        onClick={() => openLibraryPicker(di, ei)}
                        title="Seleccionar de biblioteca"
                        style={{ background: 'var(--coral-light)', border: 'none', borderRadius: 8, cursor: 'pointer', padding: '8px 12px', fontSize: 14, color: 'var(--coral)', fontWeight: 700, flexShrink: 0 }}>
                        📚
                      </button>
                    </div>

                    <input
                      className="input"
                      placeholder="Link de YouTube (ej: https://youtube.com/...)"
                      value={ex.youtube_url}
                      onChange={e => updateExercise(di, ei, 'youtube_url', e.target.value)}
                      style={{ marginBottom: 8 }}
                    />

                    {/* Modo: por reps o por tiempo */}
                    <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                      {[['reps', '🔢 Por reps'], ['time', '⏱️ Por tiempo']].map(([val, lbl]) => (
                        <button key={val} type="button" onClick={() => updateExercise(di, ei, 'tracking_type', val)} style={{
                          flex: 1, padding: '7px 4px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer',
                          border: (ex.tracking_type || 'reps') === val ? '2px solid var(--coral)' : '1px solid var(--border)',
                          background: (ex.tracking_type || 'reps') === val ? 'var(--coral-light)' : 'var(--card)',
                          color: (ex.tracking_type || 'reps') === val ? 'var(--coral)' : 'var(--muted)',
                        }}>{lbl}</button>
                      ))}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                      <div>
                        <label className="label">Series</label>
                        <input className="input" type="number" min="1" max="20" value={ex.sets}
                          onChange={e => updateExercise(di, ei, 'sets', e.target.value)} />
                      </div>
                      <div>
                        <label className="label">{ex.tracking_type === 'time' ? 'Tiempo (seg)' : 'Reps'}</label>
                        <input className="input" placeholder={ex.tracking_type === 'time' ? '30' : '10 / 8-12'} value={ex.reps}
                          onChange={e => updateExercise(di, ei, 'reps', e.target.value)} />
                      </div>
                      <div>
                        <label className="label">Peso (kg)</label>
                        <input className="input" type="number" min="0" step="0.5" placeholder={ex.tracking_type === 'time' ? 'opcional' : '20'} value={ex.weight_kg}
                          onChange={e => updateExercise(di, ei, 'weight_kg', e.target.value)} />
                      </div>
                    </div>
                  </div>
                ))}

                <button onClick={() => addExercise(di)} style={{
                  width: '100%', padding: '10px', borderRadius: 10, border: '2px dashed var(--border)',
                  background: 'none', cursor: 'pointer', color: 'var(--muted)', fontWeight: 600, fontSize: 13,
                }}>+ Agregar ejercicio</button>
                </>)}
              </div>
            );})}

            <button onClick={addDay} style={{
              width: '100%', padding: '14px', borderRadius: 12, border: '2px dashed var(--border)',
              background: 'none', cursor: 'pointer', color: 'var(--coral)', fontWeight: 700, fontSize: 14, marginBottom: 16,
            }}>+ Agregar día</button>

            <p style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 6, lineHeight: 1.4 }}>
              <b>Guardar cambios</b> = ajusta la rutina actual (correcciones pequeñas).
              <b> Nueva rutina del mes</b> = archiva la actual (queda en el historial) y activa esta.
            </p>

            {/* Rutinas anteriores (solo Lorena) */}
            {workoutPlans.filter(p => !p.is_active).length > 0 && (
              <div className="card" style={{ marginTop: 16 }}>
                <p style={{ fontWeight: 700, marginBottom: 4 }}>🗂️ Rutinas anteriores</p>
                <p style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 10 }}>Solo tú las ves. El cliente conserva su historial de entrenamientos.</p>
                {(() => {
                  // Agrupar las rutinas archivadas por mes/año
                  const archived = workoutPlans.filter(p => !p.is_active)
                    .sort((a, b) => new Date(b.start_date || b.created_at) - new Date(a.start_date || a.created_at));
                  const groups = [];
                  archived.forEach(p => {
                    const d = new Date(p.start_date || p.created_at);
                    const monthKey = `${d.getFullYear()}-${d.getMonth()}`;
                    const monthName = d.toLocaleDateString('es', { month: 'long', year: 'numeric' });
                    let g = groups.find(x => x.key === monthKey);
                    if (!g) { g = { key: monthKey, label: monthName.charAt(0).toUpperCase() + monthName.slice(1), plans: [] }; groups.push(g); }
                    g.plans.push(p);
                  });
                  const openSummary = async (p, title) => {
                    setSummaryLoading(true); setViewingPlan(null);
                    try { const r = await api.trainer.getWorkoutPlanSummary(id, p.id); r.name = title; setViewingSummary(r); }
                    catch (e) { alert(e.message); } finally { setSummaryLoading(false); }
                  };
                  // Una sola línea por mes: la última versión archivada de ese mes
                  return groups.map(g => {
                    const p = g.plans[0]; // ya vienen ordenadas más reciente primero
                    const title = p.name || g.label;
                    return (
                    <div key={g.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '11px 0', borderTop: '1px solid var(--border)' }}>
                      <div>
                        <p style={{ fontSize: 13.5, fontWeight: 800 }}>{p.name ? `${g.label} · ${p.name}` : g.label}</p>
                        <p style={{ fontSize: 11, color: 'var(--muted)' }}>
                          {new Date(p.start_date || p.created_at).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}
                          {' · '}{p.day_count} día{p.day_count !== 1 ? 's' : ''} de rutina
                          {g.plans.length > 1 ? ` · ${g.plans.length} versiones` : ''}
                        </p>
                      </div>
                      <button onClick={() => openSummary(p, title)}
                        style={{ fontSize: 12, fontWeight: 700, color: '#fff', background: 'var(--coral)', border: 'none', borderRadius: 8, padding: '7px 14px', cursor: 'pointer', flexShrink: 0 }}>
                        📊 Ver resumen
                      </button>
                    </div>
                  );});
                })()}
              </div>
            )}

            {/* Generar rutina con IA */}
            <div className="card" style={{ marginTop: 16, background: 'var(--gold-light)', border: '1.5px solid var(--gold)' }}>
              <p style={{ fontWeight: 700, marginBottom: 8, color: 'var(--gold)' }}>✨ Generar rutina con IA</p>
              <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>La IA creará un plan basado en el perfil y objetivos del cliente. Puedes darle instrucciones adicionales.</p>
              <textarea className="input" rows={2} placeholder="Instrucciones adicionales (opcional)... Ej: enfocada en piernas, sin sentadilla por rodilla"
                value={routinePrompt} onChange={e => setRoutinePrompt(e.target.value)} style={{ marginBottom: 10, resize: 'vertical' }} />
              <button className="btn-primary" onClick={genRoutine} disabled={genRoutineLoading} style={{ width: '100%', justifyContent: 'center', background: 'var(--gold)' }}>
                {genRoutineLoading ? <><span className="spinner" /> Generando…</> : '✨ Generar rutina con IA'}
              </button>
            </div>

            {/* Barra de acciones fija: siempre visible mientras editas, sin scrollear */}
            <div style={{
              position: 'sticky', bottom: 0, zIndex: 20,
              background: 'var(--card)', padding: '12px 0', marginTop: 16,
              borderTop: '1px solid var(--border)', boxShadow: '0 -6px 16px rgba(0,0,0,0.08)',
            }}>
              {creatingNew && (
                <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--coral)', marginBottom: 8, textAlign: 'center' }}>
                  📝 Estás armando una rutina NUEVA (la actual sigue activa hasta que la crees)
                </p>
              )}
              <div style={{ display: 'flex', gap: 10 }}>
                {creatingNew ? (
                  <>
                    <button onClick={cancelNewRoutine} disabled={savingWorkout} style={{ flex: 1, justifyContent: 'center', padding: '13px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--muted)', fontWeight: 700, fontSize: 13.5, cursor: 'pointer' }}>
                      Cancelar
                    </button>
                    <button onClick={newMonthlyWorkout} disabled={savingWorkout} style={{
                      flex: 2, justifyContent: 'center', padding: '13px', borderRadius: 12, border: 'none',
                      background: 'var(--coral)', color: '#fff', fontWeight: 800, fontSize: 13.5, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
                    }}>{savingWorkout ? <span className="spinner" /> : '✓ Crear y activar rutina'}</button>
                  </>
                ) : (
                  <>
                    <button className="btn-primary" onClick={saveWorkout} disabled={savingWorkout} style={{ flex: 1, justifyContent: 'center', padding: '13px', fontSize: 13.5 }}>
                      {savingWorkout ? <span className="spinner" /> : '💾 Guardar cambios'}
                    </button>
                    <button onClick={startNewRoutine} disabled={savingWorkout} style={{
                      flex: 1, justifyContent: 'center', padding: '13px',
                      borderRadius: 12, border: '2px solid var(--coral)', background: 'var(--coral-light)',
                      color: 'var(--coral)', fontWeight: 800, fontSize: 13.5, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4,
                    }}>🗓️ Empezar rutina nueva</button>
                  </>
                )}
              </div>

              {activePlanId && (
                <div style={{ marginTop: 10, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                  <button onClick={sendRoutineByEmail} disabled={sendingRoutineEmail} style={{
                    width: '100%', justifyContent: 'center', padding: '11px', borderRadius: 12,
                    border: '1.5px solid var(--border)', background: 'var(--bg)', color: 'var(--text)',
                    fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                  }}>{sendingRoutineEmail ? <span className="spinner" /> : '📧 Enviar rutina por correo a la clienta'}</button>
                  <p style={{ fontSize: 11.5, color: 'var(--muted)', textAlign: 'center', margin: '6px 0 0' }}>
                    Le llega la rutina con los videos para que la guarde (útil si algún día no puede abrir la app).
                  </p>
                  {routineEmailMsg && <p style={{ textAlign: 'center', fontWeight: 700, fontSize: 13, marginTop: 6, color: routineEmailMsg.startsWith('✅') ? '#2D9B5A' : '#dc2626' }}>{routineEmailMsg}</p>}
                </div>
              )}
            </div>
          </div>
        )
      )}

      {/* Nutrición */}
      {tab === 'nutrition' && (() => {
        return (
          <div>
            <NutritionInsights data={nutritionInsights} />
            {/* Sub-tab switcher */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 16, background: 'var(--border)', padding: 4, borderRadius: 12 }}>
              {[
                ['planner', '🍽️ Por tipo'],
                ['adherence', '📊 Cómo va'],
                // "Texto" (plan viejo) solo aparece si esta clienta todavía tiene uno,
                // para poder migrarlo o editarlo; para las que ya están en "Por tipo", se oculta.
                ...(nutrition_plan?.content ? [['text', '📝 Texto']] : []),
              ].map(([k, l]) => (
                <button key={k} onClick={() => setNutritionSubTab(k)} style={{
                  flex: 1, padding: '8px 4px', borderRadius: 10, fontWeight: 700, fontSize: 12, border: 'none', cursor: 'pointer',
                  background: nutritionSubTab === k ? 'var(--gold)' : 'transparent',
                  color: nutritionSubTab === k ? '#fff' : 'var(--muted)',
                  boxShadow: nutritionSubTab === k ? '0 1px 4px rgba(0,0,0,0.1)' : 'none',
                }}>{l}</button>
              ))}
            </div>

            {nutritionSubTab === 'planner' && (
              <>
                <SupplementsEditor clientId={id} />
                <NutritionByType clientId={id} />
              </>
            )}

            {nutritionSubTab === 'adherence' && (
              <NutritionAdherence clientId={id} />
            )}

            {nutritionSubTab === 'text' && (
              <div className="card">
                <p style={{ fontWeight: 700, marginBottom: 10 }}>✏️ Plan de alimentación (texto libre)</p>
                <textarea className="input" rows={16}
                  placeholder={"Lunes\nDesayuno: Avena con frutas — 350 kcal\nAlmuerzo: Pollo con arroz — 550 kcal\n..."}
                  value={manualNutrition}
                  onChange={e => setManualNutrition(e.target.value)}
                  style={{ marginBottom: 10, resize: 'vertical', fontFamily: 'monospace', fontSize: 13 }}
                />
                <button className="btn-primary" onClick={saveNutrition} disabled={savingNutrition || !manualNutrition.trim()} style={{ width: '100%', justifyContent: 'center', background: 'var(--gold)' }}>
                  {savingNutrition ? <><span className="spinner" /> Guardando…</> : '💾 Guardar plan'}
                </button>
              </div>
            )}

          </div>
        );
      })()}

      {/* Bio */}
      {tab === 'bio' && (
        <div>
          <div className="card" style={{ marginBottom: 16 }}>
            <p style={{ fontWeight: 700, marginBottom: 10 }}>📊 Subir bioimpedancia</p>
            <input type="file" accept="image/jpeg,image/png,image/heic,image/webp" multiple onChange={e => setBioFiles(Array.from(e.target.files))} style={{ marginBottom: 10 }} />
            {bioFiles.length > 0 && <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>{bioFiles.length} imagen{bioFiles.length > 1 ? 'es' : ''} seleccionada{bioFiles.length > 1 ? 's' : ''}</p>}
            <label style={{ fontSize: 12, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>Fecha del registro</label>
            <input type="date" value={bioDate} onChange={e => setBioDate(e.target.value)} className="input" style={{ marginBottom: 12, fontSize: 14 }} />
            <button className="btn-primary" onClick={uploadBio} disabled={!bioFiles.length || bioUploading} style={{ width: '100%', justifyContent: 'center' }}>
              {bioUploading ? <><span className="spinner" /> Procesando…</> : 'Subir y analizar'}
            </button>
          </div>
          {(!bioimpedance || bioimpedance.length === 0) ? (
            <div className="empty-state"><div className="icon">📊</div><p>El cliente aún no tiene registros de bioimpedancia</p></div>
          ) : (
            <>
              <BioCharts data={bioimpedance} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
                {bioimpedance.map(b => (
                  <div key={b.id} className="card" style={{ padding: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                      <p style={{ fontWeight: 700 }}>{fmtDate(b.logged_at, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                      <button onClick={() => deleteBio(b.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: 18, padding: '0 4px' }} title="Eliminar">🗑</button>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      {b.weight_kg != null && <BioRow label="Peso" value={`${b.weight_kg} kg`} />}
                      {b.bmi != null && <BioRow label="IMC" value={b.bmi} />}
                      {b.body_fat_pct != null && <BioRow label="% Grasa corporal" value={`${b.body_fat_pct}%`} />}
                      {b.body_fat_kg != null && <BioRow label="Peso grasa" value={`${b.body_fat_kg} kg`} />}
                      {b.muscle_mass_kg != null && <BioRow label="Peso muscular" value={`${b.muscle_mass_kg} kg`} />}
                      {b.skeletal_muscle_kg != null && <BioRow label="Músculo esquelético" value={`${b.skeletal_muscle_kg} kg`} />}
                      {b.body_water_pct != null && <BioRow label="Agua corporal" value={`${b.body_water_pct}%`} />}
                      {b.visceral_fat != null && <BioRow label="Grasa visceral" value={b.visceral_fat} />}
                      {b.bmr_kcal != null && <BioRow label="Metabolismo basal" value={`${b.bmr_kcal} kcal`} />}
                      {b.calorie_target != null && <BioRow label="Calorías objetivo" value={`${b.calorie_target} kcal`} />}
                    </div>
                    {(b.target_muscle_kg != null || b.target_fat_loss_kg != null) && (
                      <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                        <p style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600, marginBottom: 8 }}>OBJETIVOS</p>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                          {b.target_muscle_kg != null && <BioRow label="Músculo a ganar" value={`+${b.target_muscle_kg} kg`} />}
                          {b.target_fat_loss_kg != null && <BioRow label="Grasa a perder" value={`-${b.target_fat_loss_kg} kg`} />}
                        </div>
                      </div>
                    )}
                    {b.ai_summary && (
                      <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)', background: 'var(--coral-light)', borderRadius: 10, padding: 12 }}>
                        <p style={{ fontSize: 11, color: 'var(--coral)', fontWeight: 700, marginBottom: 6 }}>✨ Análisis</p>
                        <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text)' }}>{b.ai_summary}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Ver rutina archivada (solo lectura) */}
      {(viewingSummary || summaryLoading) && (() => {
        const closeAll = () => { setViewingSummary(null); setViewingPlan(null); };
        const s = viewingSummary;
        const fmt = (d) => d ? new Date(`${d}T00:00:00`).toLocaleDateString('es', { day: 'numeric', month: 'short' }) : '';
        const adhPct = s && s.expectedDays ? Math.min(Math.round((s.daysTrained / s.expectedDays) * 100), 100) : 0;
        const Stat = ({ label, value, sub, color }) => (
          <div style={{ flex: 1, minWidth: 110, background: 'var(--bg)', borderRadius: 12, padding: '10px 12px' }}>
            <p style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase' }}>{label}</p>
            <p style={{ fontSize: 20, fontWeight: 900, color: color || 'var(--text)' }}>{value}</p>
            {sub && <p style={{ fontSize: 10, color: 'var(--muted)' }}>{sub}</p>}
          </div>
        );
        return (
        <div onClick={closeAll} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: 16, overflowY: 'auto' }}>
          <div onClick={e => e.stopPropagation()} className="card" style={{ maxWidth: 520, width: '100%', marginTop: 24, marginBottom: 24 }}>
            {summaryLoading && !s ? (
              <div style={{ textAlign: 'center', padding: 40 }}><div className="spinner" style={{ borderTopColor: 'var(--coral)', borderColor: 'var(--border)', width: 28, height: 28 }} /></div>
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                  <div>
                    <p style={{ fontWeight: 900, fontSize: 18 }}>📊 {s.name}</p>
                    <p style={{ fontSize: 12, color: 'var(--muted)' }}>{fmt(s.period.start)} – {fmt(s.period.end)} · {s.period.days} días</p>
                  </div>
                  <button onClick={closeAll} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: 'var(--muted)' }}>✕</button>
                </div>

                {/* Adherencia */}
                <div style={{ margin: '16px 0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)' }}>🔥 Adherencia</span>
                    <span style={{ fontSize: 12, fontWeight: 800, color: adhPct >= 70 ? '#2D9B5A' : adhPct >= 40 ? '#E0A32E' : '#E05252' }}>
                      {s.daysTrained} de {s.expectedDays} días · {adhPct}%
                    </span>
                  </div>
                  <div style={{ height: 10, background: 'var(--border)', borderRadius: 8, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${adhPct}%`, background: adhPct >= 70 ? '#2D9B5A' : adhPct >= 40 ? '#E0A32E' : '#E05252', borderRadius: 8 }} />
                  </div>
                </div>

                {/* Stats rápidas */}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
                  <Stat label="Series" value={s.totalSets} sub="registradas" />
                  <Stat label="Agua" value={s.avgWater != null ? `${s.avgWater}` : '—'} sub="vasos/día prom." />
                  <Stat label="Comidas" value={s.avgCalories != null ? `${s.avgCalories}` : '—'} sub="kcal/día prom." />
                </div>

                {/* Peso */}
                <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginBottom: 6 }}>📉 Peso en el periodo</p>
                {s.weightSeries.length >= 2 ? (
                  <>
                    <p style={{ fontSize: 13, marginBottom: 8 }}>
                      {s.weightSeries[0].weight} kg → <b>{s.weightSeries[s.weightSeries.length - 1].weight} kg</b>
                      {(() => { const d = +(s.weightSeries[s.weightSeries.length - 1].weight - s.weightSeries[0].weight).toFixed(1); return <span style={{ color: d < 0 ? '#2D9B5A' : d > 0 ? '#E0A32E' : 'var(--muted)', fontWeight: 800 }}> ({d > 0 ? '+' : ''}{d} kg)</span>; })()}
                    </p>
                    <ResponsiveContainer width="100%" height={120}>
                      <LineChart data={s.weightSeries.map(w => ({ d: fmt(w.date), peso: w.weight }))}>
                        <XAxis dataKey="d" tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                        <Tooltip formatter={v => [`${v} kg`, 'Peso']} contentStyle={{ borderRadius: 8, border: 'none', fontSize: 12 }} />
                        <Line type="monotone" dataKey="peso" stroke="#FF6B6B" strokeWidth={2.5} dot={{ r: 3 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </>
                ) : (
                  <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12 }}>Pocas mediciones de peso en el periodo.</p>
                )}

                {/* Progresión de cargas */}
                {s.loadProgress.length > 0 && (
                  <div style={{ marginTop: 16 }}>
                    <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginBottom: 8 }}>📈 Progresión de cargas</p>
                    {s.loadProgress.slice(0, 8).map((e, i) => (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '5px 0', borderTop: i ? '1px solid var(--border)' : 'none' }}>
                        <span style={{ fontSize: 13, fontWeight: 600, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.name}</span>
                        <span style={{ fontSize: 12, color: 'var(--muted)', marginRight: 8 }}>{e.from} → {e.to} kg</span>
                        <span style={{ fontSize: 12, fontWeight: 800, color: e.delta > 0 ? '#2D9B5A' : e.delta < 0 ? '#E05252' : 'var(--muted)' }}>
                          {e.delta > 0 ? `↑ +${e.delta}` : e.delta < 0 ? `↓ ${e.delta}` : '='}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Ver ejercicios de la rutina */}
                <button onClick={async () => {
                  if (viewingPlan) { setViewingPlan(null); return; }
                  try { const r = await api.trainer.getWorkoutPlan(id, s.plan.id); setViewingPlan(r.plan); } catch (e) { alert(e.message); }
                }} style={{ marginTop: 18, width: '100%', padding: '10px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', cursor: 'pointer', fontWeight: 700, fontSize: 13, color: 'var(--muted)' }}>
                  {viewingPlan ? '▲ Ocultar ejercicios' : '▼ Ver ejercicios de esta rutina'}
                </button>
                {viewingPlan && (viewingPlan.days || []).map(day => (
                  <div key={day.id} style={{ marginTop: 10, background: 'var(--bg)', borderRadius: 12, padding: 12 }}>
                    <p style={{ fontWeight: 700, marginBottom: 6 }}>{day.day_name}</p>
                    {(day.exercises || []).map(ex => (
                      <p key={ex.id} style={{ fontSize: 13, padding: '3px 0' }}>• {ex.name} <span style={{ color: 'var(--muted)' }}>— {ex.sets}×{ex.reps}{ex.weight_kg ? ` · ${ex.weight_kg} kg` : ''}</span></p>
                    ))}
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
        );
      })()}

      {/* Comparación de fotos (overlay) */}
      {photoComparing && photoSelected.length === 2 && progress && (() => {
        const a = progress.photos.find(r => r.id === photoSelected[0]);
        const b = progress.photos.find(r => r.id === photoSelected[1]);
        if (!a || !b) return null;
        return <PhotoCompareView a={a} b={b} userId={id} onClose={() => setPhotoComparing(false)} />;
      })()}

      {/* PROGRESO */}
      {tab === 'progreso' && (
        <div>
          {!progress ? <div style={{ textAlign: 'center', padding: 48 }}><div className="spinner" style={{ borderTopColor: 'var(--coral)', borderColor: 'var(--border)', width: 28, height: 28 }} /></div> : (
            <>
              <ProgressComparisonChart bioimpedance={bioimpedance} measurements={progress.measurements} />
              {progress.measurements.length > 1 && <TrainerProgressCharts measurements={progress.measurements} />}
              {/* Upload panel */}
              <div className="card" style={{ marginBottom: 16 }}>
                <p style={{ fontWeight: 700, marginBottom: 14 }}>📸 Nuevo registro de fotos</p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 12 }}>
                  {ANGLES.map(({ key, label, icon }) => (
                    <label key={key} style={{ cursor: 'pointer' }}>
                      <div style={{ border: '2px dashed var(--border)', borderRadius: 12, aspectRatio: '3/4', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', background: photoPreviews[key] ? 'transparent' : 'var(--surface)', position: 'relative' }}>
                        {photoPreviews[key] ? (
                          <img src={photoPreviews[key]} alt={label} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          <><span style={{ fontSize: 22 }}>{icon}</span><span style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>{label}</span></>
                        )}
                      </div>
                      <input type="file" accept="image/jpeg,image/png,image/heic,image/webp" style={{ display: 'none' }} onChange={e => {
                        const f = e.target.files[0];
                        if (!f) return;
                        setPhotoFiles(prev => ({ ...prev, [key]: f }));
                        setPhotoPreviews(prev => ({ ...prev, [key]: URL.createObjectURL(f) }));
                      }} />
                    </label>
                  ))}
                </div>
                <label style={{ fontSize: 12, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>Fecha</label>
                <input type="date" value={photoDate} onChange={e => setPhotoDate(e.target.value)} className="input" style={{ marginBottom: 10, fontSize: 14 }} />
                <input type="text" placeholder="Nota (opcional)" value={photoNote} onChange={e => setPhotoNote(e.target.value)} className="input" style={{ marginBottom: 12, fontSize: 14 }} />
                <button className="btn-primary" disabled={!Object.values(photoFiles).some(Boolean) || photoUploading} style={{ width: '100%', justifyContent: 'center' }}
                  onClick={async () => {
                    setPhotoUploading(true);
                    try {
                      const fd = new FormData();
                      ANGLES.forEach(({ key }) => { if (photoFiles[key]) fd.append(key, photoFiles[key]); });
                      fd.append('note', photoNote);
                      fd.append('date', photoDate);
                      fd.append('user_id', id);
                      const res = await api.progressPhotos.uploadRegisterForClient(fd);
                      if (res.error) throw new Error(res.error);
                      setPhotoFiles({ frente: null, espalda: null, perfil: null });
                      setPhotoPreviews({ frente: null, espalda: null, perfil: null });
                      setPhotoNote('');
                      load();
                    } catch (e) { alert(e.message); }
                    finally { setPhotoUploading(false); }
                  }}>
                  {photoUploading ? <><span className="spinner" /> Subiendo…</> : 'Guardar fotos'}
                </button>
              </div>

              {/* Gallery */}
              {progress.photos.length > 0 ? (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <p style={{ fontWeight: 700 }}>Registros anteriores</p>
                    {photoSelected.length === 2 && (
                      <button className="btn-primary" style={{ fontSize: 13, padding: '6px 14px' }} onClick={() => setPhotoComparing(true)}>
                        Comparar →
                      </button>
                    )}
                  </div>
                  {progress.photos.length >= 2 && (
                    <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>
                      {photoSelected.length === 0 ? 'Toca 2 registros para compararlos con IA'
                        : photoSelected.length === 1 ? 'Selecciona otro para comparar'
                        : '2 seleccionados'}
                    </p>
                  )}
                  {progress.photos.map(reg => {
                    const sel = photoSelected.includes(reg.id);
                    return (
                    <div key={reg.id} className="card" style={{ marginBottom: 12, border: sel ? '2px solid var(--coral)' : '2px solid transparent', cursor: 'pointer' }}
                      onClick={() => setPhotoSelected(prev => prev.includes(reg.id) ? prev.filter(x => x !== reg.id) : prev.length >= 2 ? [prev[1], reg.id] : [...prev, reg.id])}>
                      <p style={{ fontWeight: 700, fontSize: 13, marginBottom: 10 }}>
                        {new Date(reg.date).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })}
                        {reg.note ? <span style={{ fontWeight: 400, color: 'var(--muted)', marginLeft: 8 }}>{reg.note}</span> : null}
                        {sel ? <span style={{ float: 'right', color: 'var(--coral)', fontWeight: 700 }}>✓</span> : null}
                      </p>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                        {['frente','espalda','perfil'].map(angle => (
                          <div key={angle}>
                            {reg.photos[angle] ? (
                              <img src={photoUrl(reg.photos[angle].image_url, 400)} alt={angle} loading="lazy" onClick={e => { e.stopPropagation(); setLightbox(photoUrl(reg.photos[angle].image_url)); }} style={{ width: '100%', aspectRatio: '3/4', objectFit: 'cover', borderRadius: 10, cursor: 'zoom-in', display: 'block' }} />
                            ) : (
                              <div style={{ width: '100%', aspectRatio: '3/4', borderRadius: 10, background: 'var(--surface)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <span style={{ fontSize: 10, color: 'var(--muted)' }}>Sin foto</span>
                              </div>
                            )}
                            <p style={{ fontSize: 10, color: 'var(--muted)', textAlign: 'center', marginTop: 3, textTransform: 'capitalize' }}>{angle}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                    );
                  })}
                </div>
              ) : null}
            </>
          )}
        </div>
      )}

      {/* ADHERENCIA — heatmap */}
      {tab === 'adherencia' && (
        <div>
          {!adherenceDetail ? <div style={{ textAlign: 'center', padding: 48 }}><div className="spinner" style={{ borderTopColor: 'var(--coral)', borderColor: 'var(--border)', width: 28, height: 28 }} /></div> : (
            adherenceDetail.length === 0 ? (
              <div className="empty-state"><div className="icon">🗓</div><p>Sin registros de adherencia aún</p></div>
            ) : (() => {
              const byDate = {};
              adherenceDetail.forEach(r => {
                const d = String(r.tracked_date).slice(0, 10);
                byDate[d] = r;
              });
              const workoutDays = adherenceDetail.filter(r => r.workout_done).length;
              const dietDays    = adherenceDetail.filter(r => r.diet_followed).length;
              const total       = adherenceDetail.length;

              // build 10-week grid (70 days back)
              const cells = [];
              for (let i = 69; i >= 0; i--) {
                const d = new Date(); d.setDate(d.getDate() - i);
                cells.push(d.toISOString().slice(0, 10));
              }
              const weeks = [];
              for (let w = 0; w < 10; w++) weeks.push(cells.slice(w * 7, w * 7 + 7));

              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {/* Summary pills */}
                  <div style={{ display: 'flex', gap: 10 }}>
                    {[
                      { label: 'Entrenos', value: workoutDays, total, color: '#FF6B6B' },
                      { label: 'Dieta', value: dietDays, total, color: '#16a34a' },
                    ].map(s => (
                      <div key={s.label} className="card" style={{ flex: 1, textAlign: 'center', padding: '14px 10px' }}>
                        <p style={{ fontSize: 24, fontWeight: 900, color: s.color }}>{s.value}<span style={{ fontSize: 14, color: 'var(--muted)', fontWeight: 400 }}>/{s.total}</span></p>
                        <p style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>{s.label}</p>
                        <div style={{ background: 'var(--border)', borderRadius: 99, height: 6, marginTop: 8, overflow: 'hidden' }}>
                          <div style={{ width: `${Math.round((s.value / s.total) * 100)}%`, height: '100%', background: s.color, borderRadius: 99 }} />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Heatmap */}
                  <div className="card">
                    <p style={{ fontWeight: 700, marginBottom: 14 }}>Últimos 70 días</p>
                    <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
                      {['D','L','M','X','J','V','S'].map(d => (
                        <div key={d} style={{ flex: 1, fontSize: 10, color: 'var(--muted)', textAlign: 'center' }}>{d}</div>
                      ))}
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {weeks.map((week, wi) => (
                        <div key={wi} style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {week.map(day => {
                            const r = byDate[day];
                            const bg = !r ? 'var(--border)'
                              : r.workout_done && r.diet_followed ? '#16a34a'
                              : r.workout_done ? '#FF6B6B'
                              : r.diet_followed ? '#C99A1E'
                              : '#f3f4f6';
                            return (
                              <div key={day} title={day} style={{ aspectRatio: '1', borderRadius: 4, background: bg }} />
                            );
                          })}
                        </div>
                      ))}
                    </div>
                    <div style={{ display: 'flex', gap: 12, marginTop: 12, flexWrap: 'wrap' }}>
                      {[
                        { color: '#16a34a', label: 'Entreno + dieta' },
                        { color: '#FF6B6B', label: 'Solo entreno' },
                        { color: '#C99A1E', label: 'Solo dieta' },
                        { color: 'var(--border)', label: 'Sin registro' },
                      ].map(l => (
                        <div key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <div style={{ width: 12, height: 12, borderRadius: 3, background: l.color }} />
                          <span style={{ fontSize: 11, color: 'var(--muted)' }}>{l.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* LOGS DE EJERCICIOS */}
      {tab === 'logs' && (
        <div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
            {[{ k: 'ciclo', l: '📅 Cierre de ciclo' }, { k: 'diario', l: '📖 Diario' }].map(t => (
              <button key={t.k} onClick={() => setLogsView(t.k)} style={{
                flex: 1, padding: '10px', borderRadius: 10, border: 'none', cursor: 'pointer', fontWeight: 800, fontSize: 13,
                background: logsView === t.k ? 'var(--coral)' : 'var(--card)', color: logsView === t.k ? '#fff' : 'var(--muted)',
                boxShadow: logsView === t.k ? '0 1px 4px rgba(0,0,0,0.1)' : 'none',
              }}>{t.l}</button>
            ))}
          </div>
          {logsView === 'ciclo' ? (
            <CycleSummaryView data={cycleSummary} />
          ) : !workoutLogs ? (
            <div style={{ textAlign: 'center', padding: 48 }}><div className="spinner" style={{ borderTopColor: 'var(--coral)', borderColor: 'var(--border)', width: 28, height: 28 }} /></div>
          ) : !workoutLogs.sessions?.length ? (
            <div className="empty-state"><div className="icon">🏋️</div><p>El cliente aún no ha registrado ningún ejercicio</p></div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Stats */}
              {workoutLogs.summary && (
                <div style={{ display: 'flex', gap: 10 }}>
                  {[
                    { label: 'Racha', value: workoutLogs.summary.streak, unit: 'días', icon: '🔥', color: '#FF6B4A' },
                    { label: 'Últ. 30 días', value: workoutLogs.summary.days_this_month, unit: 'días', icon: '📅', color: '#6366f1' },
                    { label: 'Sesiones', value: workoutLogs.summary.total_sessions, unit: 'total', icon: '🏋️', color: '#059669' },
                  ].map(s => (
                    <div key={s.label} style={{
                      flex: 1, borderRadius: 16, padding: '14px 10px', textAlign: 'center',
                      background: `${s.color}12`, border: `1.5px solid ${s.color}30`,
                    }}>
                      <p style={{ fontSize: 22, marginBottom: 2 }}>{s.icon}</p>
                      <p style={{ fontSize: 22, fontWeight: 900, color: s.color, lineHeight: 1 }}>{s.value}</p>
                      <p style={{ fontSize: 10, color: 'var(--muted)', marginTop: 3, fontWeight: 600 }}>{s.unit} · {s.label}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Heatmap */}
              <WorkoutHeatmap sessions={workoutLogs.sessions} />

              {/* Sesiones — collapsed by default, show last 3 open */}
              <p style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>Últimas sesiones</p>
              {workoutLogs.sessions.map((session, idx) => (
                <SessionCard key={session.date + session.day_name}
                  session={session}
                  defaultOpen={idx < 2}
                  prevSession={workoutLogs.sessions.slice(idx + 1).find(s => s.day_name === session.day_name)} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* NOTAS */}
      {tab === 'notas' && (
        <div className="card">
          <p style={{ fontWeight: 700, marginBottom: 12 }}>📓 Notas privadas</p>
          <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>Solo tú puedes ver estas notas. El cliente no tiene acceso.</p>
          <textarea
            className="input"
            rows={14}
            placeholder="Observaciones, seguimiento, recordatorios sobre esta cliente..."
            value={notes}
            onChange={e => setNotes(e.target.value)}
            style={{ resize: 'vertical', marginBottom: 12, fontFamily: 'inherit', lineHeight: 1.6 }}
          />
          <button className="btn-primary" onClick={async () => {
            setSavingNotes(true);
            try { await api.trainer.saveNotes(id, notes); setSaveMsg('✅ Notas guardadas'); setTimeout(() => setSaveMsg(''), 3000); } catch(e) { setSaveMsg('❌ ' + e.message); setTimeout(() => setSaveMsg(''), 4000); } finally { setSavingNotes(false); }
          }} disabled={savingNotes} style={{ width: '100%', justifyContent: 'center' }}>
            {savingNotes ? <span className="spinner" /> : '💾 Guardar notas'}
          </button>
        </div>
      )}

      {tab === 'facturacion' && (
        <div className="card">
          <p style={{ fontWeight: 700, marginBottom: 4 }}>💰 Facturación de {user.name}</p>
          <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 16 }}>Esta información aparece en el panel de ingresos.</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
            <div>
              <label className="label">Cuota mensual (COP $)</label>
              <input className="input" type="number" min="0" placeholder="Ej: 150000"
                value={billing.monthly_fee}
                onChange={e => setBilling(b => ({ ...b, monthly_fee: e.target.value }))} />
            </div>
            <div>
              <label className="label">Próximo pago</label>
              <input className="input" type="date"
                value={billing.next_payment_date}
                onChange={e => setBilling(b => ({ ...b, next_payment_date: e.target.value }))} />
            </div>
          </div>
          <div style={{ marginBottom: 14 }}>
            <label className="label">Notas (opcional)</label>
            <input className="input" type="text" placeholder="Ej: Paga el 1 de cada mes"
              value={billing.notes}
              onChange={e => setBilling(b => ({ ...b, notes: e.target.value }))} />
          </div>
          <button className="btn-primary" disabled={savingBilling} style={{ width: '100%', justifyContent: 'center' }} onClick={async () => {
            setSavingBilling(true);
            try {
              await api.trainer.saveBilling(id, { monthly_fee: billing.monthly_fee ? Number(billing.monthly_fee) : null, next_payment_date: billing.next_payment_date || null, notes: billing.notes || null });
              alert('Guardado ✓');
            } catch(e) { alert(e.message); }
            finally { setSavingBilling(false); }
          }}>
            {savingBilling ? <span className="spinner" /> : '💾 Guardar'}
          </button>
        </div>
      )}

      {/* Library Picker Modal */}
      {pickerTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 200, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}
          onClick={e => e.target === e.currentTarget && setPickerTarget(null)}>
          <div style={{ background: 'var(--card)', borderRadius: '20px 20px 0 0', width: '100%', maxWidth: 600, maxHeight: '80vh', display: 'flex', flexDirection: 'column', padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <p style={{ fontWeight: 800, fontSize: 16 }}>📚 Seleccionar de biblioteca</p>
              <button onClick={() => setPickerTarget(null)} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--muted)' }}>✕</button>
            </div>
            <input className="input" placeholder="Buscar ejercicio..." value={libSearch}
              onChange={e => setLibSearch(e.target.value)} style={{ marginBottom: 14 }} />
            <div style={{ overflowY: 'auto', flex: 1 }}>
              {!library ? (
                <div style={{ textAlign: 'center', padding: 32 }}><div className="spinner" style={{ borderTopColor: 'var(--coral)', borderColor: 'var(--border)', width: 28, height: 28 }} /></div>
              ) : library.filter(e => !libSearch || e.name.toLowerCase().includes(libSearch.toLowerCase())).length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--muted)', padding: 24, fontSize: 14 }}>
                  {library.length === 0 ? 'La biblioteca está vacía. Ve a Biblioteca para agregar ejercicios.' : 'Sin resultados'}
                </p>
              ) : (
                library.filter(e => !libSearch || e.name.toLowerCase().includes(libSearch.toLowerCase())).map(ex => (
                  <div key={ex.id} onClick={() => pickFromLibrary(ex)}
                    style={{ padding: '12px 14px', borderRadius: 12, marginBottom: 8, cursor: 'pointer', background: 'var(--bg)', display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontWeight: 700, fontSize: 14 }}>{ex.name}</p>
                      <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{ex.muscle_group || 'Sin grupo'}{ex.variations?.length > 0 ? ` · ${ex.variations.length} variación${ex.variations.length !== 1 ? 'es' : ''}` : ''}</p>
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--coral)', fontWeight: 700 }}>Seleccionar →</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>

    {lightbox && (
      <div
        onClick={() => setLightbox(null)}
        style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.88)',
          zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, cursor: 'zoom-out',
        }}
      >
        <img src={lightbox} alt="" style={{ maxWidth: '100%', maxHeight: '90vh', borderRadius: 12, objectFit: 'contain' }} />
      </div>
    )}
    </>
  );
}

const PROG_FIELDS = [
  { key: 'weight_kg', label: 'Peso', unit: 'kg', icon: '⚖️' },
  { key: 'arm_cm',    label: 'Brazo', unit: 'cm', icon: '💪' },
  { key: 'chest_cm',  label: 'Pecho', unit: 'cm', icon: '📏' },
  { key: 'waist_cm',  label: 'Cintura', unit: 'cm', icon: '🎯' },
  { key: 'hip_cm',    label: 'Cadera', unit: 'cm', icon: '📐' },
  { key: 'thigh_cm',  label: 'Muslo', unit: 'cm', icon: '🦵' },
  { key: 'calf_cm',   label: 'Pantorrilla', unit: 'cm', icon: '🦵' },
  { key: 'forearm_cm',label: 'Antebrazo', unit: 'cm', icon: '💪' },
];

const PROGRESS_METRICS = [
  // Medidas corporales
  { key: 'weight_kg',          label: 'Peso',            unit: 'kg',   src: 'meas', goodDown: true  },
  { key: 'waist_cm',           label: 'Cintura',         unit: 'cm',   src: 'meas', goodDown: true  },
  { key: 'hip_cm',             label: 'Cadera',          unit: 'cm',   src: 'meas', goodDown: false },
  { key: 'arm_cm',             label: 'Brazo',           unit: 'cm',   src: 'meas', goodDown: false },
  { key: 'thigh_cm',           label: 'Muslo',           unit: 'cm',   src: 'meas', goodDown: false },
  { key: 'chest_cm',           label: 'Pecho',           unit: 'cm',   src: 'meas', goodDown: false },
  // Bioimpedancia
  { key: 'body_fat_pct',       label: '% Grasa',         unit: '%',    src: 'bio',  goodDown: true  },
  { key: 'body_fat_kg',        label: 'Grasa (kg)',      unit: 'kg',   src: 'bio',  goodDown: true  },
  { key: 'muscle_mass_kg',     label: 'Músculo',         unit: 'kg',   src: 'bio',  goodDown: false },
  { key: 'skeletal_muscle_kg', label: 'M. Esquelético',  unit: 'kg',   src: 'bio',  goodDown: false },
  { key: 'body_water_pct',     label: '% Agua',          unit: '%',    src: 'bio',  goodDown: false },
  { key: 'visceral_fat',       label: 'Grasa visceral',  unit: '',     src: 'bio',  goodDown: true  },
  { key: 'bmr_kcal',           label: 'Metabolismo',     unit: 'kcal', src: 'bio',  goodDown: false },
];

function ProgressComparisonChart({ bioimpedance, measurements }) {
  const bioSorted  = [...(bioimpedance || [])].reverse();
  const measSorted = [...(measurements || [])].reverse();

  const bioByDate  = Object.fromEntries(bioSorted.map(b  => [b.logged_at?.slice(0,10), b]));
  const measByDate = Object.fromEntries(measSorted.map(m => [m.logged_at?.slice(0,10), m]));
  const allDates   = [...new Set([...Object.keys(bioByDate), ...Object.keys(measByDate)])].sort();

  const active = PROGRESS_METRICS.filter(m => {
    const src = m.src === 'bio' ? bioByDate : measByDate;
    return Object.values(src).some(r => r[m.key] != null);
  });

  const [selected, setSelected] = useState(null);

  const metric = selected
    ? active.find(m => m.key === selected) || active[0]
    : active[0];

  if (!metric || allDates.length < 2) return null;

  const src = metric.src === 'bio' ? bioByDate : measByDate;
  const points = allDates
    .map(d => ({ date: d.slice(5).replace('-', '/'), value: src[d]?.[metric.key] != null ? Number(src[d][metric.key]) : null }))
    .filter(p => p.value != null);

  if (points.length < 2) return null;

  const first = points[0].value;
  const last  = points[points.length - 1].value;
  const diff  = +(last - first).toFixed(2);
  const isGood = metric.goodDown ? diff <= 0 : diff >= 0;
  const diffColor = diff === 0 ? 'var(--muted)' : isGood ? '#16a34a' : '#dc2626';
  const lineColor = '#E07055';

  const CustomTooltip = ({ active: a, payload }) => {
    if (!a || !payload?.length) return null;
    return (
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '8px 14px', fontSize: 13 }}>
        <p style={{ color: 'var(--muted)', marginBottom: 2, fontSize: 11 }}>{payload[0]?.payload?.date}</p>
        <p style={{ fontWeight: 700, color: 'var(--text)' }}>{payload[0]?.value} <span style={{ fontWeight: 400, color: 'var(--muted)' }}>{metric.unit}</span></p>
      </div>
    );
  };

  return (
    <div className="card" style={{ padding: 20, marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
        <p style={{ fontWeight: 700, fontSize: 15 }}>📈 Progreso</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontVariantNumeric: 'tabular-nums' }}>
          <span style={{ fontSize: 13, color: 'var(--muted)' }}>Total:</span>
          <span style={{ fontWeight: 700, fontSize: 14, color: diffColor }}>{diff > 0 ? '+' : ''}{diff}{metric.unit ? ' '+metric.unit : ''}</span>
        </div>
      </div>

      {/* Metric selector */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 20 }}>
        {active.map(m => (
          <button
            key={m.key}
            onClick={() => setSelected(m.key)}
            style={{
              padding: '5px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600,
              border: metric.key === m.key ? '2px solid var(--coral)' : '1.5px solid var(--border)',
              background: metric.key === m.key ? 'var(--coral)' : 'transparent',
              color: metric.key === m.key ? '#fff' : 'var(--muted)',
              cursor: 'pointer', transition: 'all 0.15s',
            }}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Chart */}
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={points} margin={{ top: 8, right: 16, left: -20, bottom: 0 }}>
          <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={false} tickLine={false} domain={['auto', 'auto']} />
          <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'var(--border)', strokeWidth: 1 }} />
          <Line
            type="monotone" dataKey="value" stroke={lineColor}
            strokeWidth={2.5} dot={{ r: 4, fill: lineColor, strokeWidth: 0 }}
            activeDot={{ r: 6, fill: lineColor, stroke: '#fff', strokeWidth: 2 }}
            connectNulls
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function TrainerProgressCharts({ measurements }) {
  const chartData = [...measurements].reverse().map(r => ({
    date: fmtDate(r.logged_at),
    ...PROG_FIELDS.reduce((acc, f) => ({ ...acc, [f.key]: r[f.key] ?? null }), {}),
  }));

  const fieldStats = PROG_FIELDS.map(f => {
    const pts = chartData.filter(d => d[f.key] != null);
    if (pts.length < 2) return null;
    const first = pts[0][f.key];
    const last  = pts[pts.length - 1][f.key];
    const diff  = parseFloat((last - first).toFixed(1));
    const isWeight = f.key === 'weight_kg';
    const good = isWeight ? diff < 0 : diff > 0;
    return { ...f, pts, first, last, diff, good };
  }).filter(Boolean);

  if (!fieldStats.length) return null;

  const wins = [...fieldStats].filter(s => s.good).sort((a, b) =>
    Math.abs(b.diff) / Math.abs(b.first) - Math.abs(a.diff) / Math.abs(a.first)
  );
  const bestWin = wins[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 16 }}>
      {bestWin && (
        <div style={{ background: 'linear-gradient(135deg, #16a34a 0%, #15803d 100%)', borderRadius: 18, padding: '20px 22px', color: '#fff', display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ fontSize: 40 }}>🏆</div>
          <div>
            <p style={{ fontSize: 11, fontWeight: 700, opacity: 0.8, letterSpacing: 1, marginBottom: 4 }}>MAYOR LOGRO</p>
            <p style={{ fontSize: 20, fontWeight: 800, marginBottom: 2 }}>
              {bestWin.key === 'weight_kg' ? '▼' : '▲'} {Math.abs(bestWin.diff)} {bestWin.unit} de {bestWin.label}
            </p>
            <p style={{ fontSize: 13, opacity: 0.85 }}>{bestWin.first} → {bestWin.last} {bestWin.unit} · {bestWin.pts.length} mediciones</p>
          </div>
        </div>
      )}
      {fieldStats.map(s => {
        const color = s.good ? '#16a34a' : s.diff === 0 ? '#6b7280' : '#dc2626';
        const gradId = `tgrad-${s.key}`;
        const fewData = s.pts.length < 4;
        return (
          <div key={s.key} className="card" style={{ borderTop: `3px solid ${color}`, paddingTop: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: fewData ? 14 : 10 }}>
              <div>
                <p style={{ fontWeight: 700, fontSize: 15 }}>{s.icon} {s.label}</p>
                <p style={{ fontSize: 12, color, fontWeight: 700, marginTop: 2 }}>
                  {s.diff > 0 ? '▲ +' : s.diff < 0 ? '▼ ' : ''}{s.diff} {s.unit}
                  <span style={{ fontWeight: 400, color: 'var(--muted)', marginLeft: 6 }}>desde inicio</span>
                </p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <p style={{ fontSize: 22, fontWeight: 800, color }}>{s.last}<span style={{ fontSize: 12, fontWeight: 400 }}> {s.unit}</span></p>
                <p style={{ fontSize: 11, color: 'var(--muted)' }}>antes: {s.first} {s.unit}</p>
              </div>
            </div>
            {fewData ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0' }}>
                <div style={{ flex: 1, background: 'var(--bg)', borderRadius: 12, padding: '10px 14px', textAlign: 'center' }}>
                  <p style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>{s.pts[0].date}</p>
                  <p style={{ fontSize: 20, fontWeight: 800, color: 'var(--muted)' }}>{s.first}<span style={{ fontSize: 11, fontWeight: 400 }}> {s.unit}</span></p>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                  <div style={{ fontSize: 22, color }}>{s.diff < 0 ? '▼' : s.diff > 0 ? '▲' : '→'}</div>
                  <div style={{ fontSize: 11, fontWeight: 700, color, background: color + '18', borderRadius: 8, padding: '2px 8px' }}>
                    {s.diff > 0 ? '+' : ''}{s.diff} {s.unit}
                  </div>
                </div>
                <div style={{ flex: 1, background: color + '12', borderRadius: 12, padding: '10px 14px', textAlign: 'center', border: `1.5px solid ${color}30` }}>
                  <p style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>{s.pts[s.pts.length - 1].date}</p>
                  <p style={{ fontSize: 20, fontWeight: 800, color }}>{s.last}<span style={{ fontSize: 11, fontWeight: 400 }}> {s.unit}</span></p>
                </div>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={90}>
                <AreaChart data={s.pts} margin={{ top: 5, right: 5, left: 5, bottom: 0 }}>
                  <defs>
                    <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={color} stopOpacity={0.25} />
                      <stop offset="95%" stopColor={color} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={v => [`${v} ${s.unit}`, s.label]} contentStyle={{ borderRadius: 10, border: 'none', boxShadow: '0 2px 12px rgba(0,0,0,0.12)', fontSize: 13 }} />
                  <Area type="monotone" dataKey={s.key} stroke={color} strokeWidth={2.5} fill={`url(#${gradId})`}
                    dot={(props) => {
                      const isFirst = props.index === 0;
                      const isLast  = props.index === s.pts.length - 1;
                      if (!isFirst && !isLast) return <g key={props.key} />;
                      return <circle key={props.key} cx={props.cx} cy={props.cy} r={5} fill={color} stroke="#fff" strokeWidth={2} />;
                    }}
                    connectNulls
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        );
      })}
    </div>
  );
}

function InfoRow({ label, value }) {
  if (value == null || value === '') return null;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border)', fontSize: 14 }}>
      <span style={{ color: 'var(--muted)' }}>{label}</span>
      <span style={{ fontWeight: 600 }}>{value}</span>
    </div>
  );
}

const GOAL_LABELS = { fat_loss: 'Pérdida de grasa', muscle_gain: 'Ganar músculo', maintenance: 'Mantenimiento', health: 'Salud general' };

function parseJson(v) {
  try {
    const a = typeof v === 'string' ? JSON.parse(v) : v;
    if (Array.isArray(a)) return a.map(k => GOAL_LABELS[k] || k).join(', ');
    return GOAL_LABELS[v] || v;
  } catch { return v; }
}

const DAY_COLORS = {
  'lunes':     '#6366f1',
  'martes':    '#8b5cf6',
  'miércoles': '#0ea5e9',
  'jueves':    '#f59e0b',
  'viernes':   '#FF6B4A',
  'sábado':    '#059669',
  'domingo':   '#ec4899',
  'libre':     '#FF6B4A',
};

function dayColor(dayName) {
  if (!dayName) return '#6366f1';
  const key = dayName.toLowerCase().split(':')[0].trim().split(' ')[0];
  return DAY_COLORS[key] || '#6366f1';
}

function WorkoutHeatmap({ sessions }) {
  const today = new Date();
  const days = Array.from({ length: 35 }, (_, i) => {
    const d = new Date(today); d.setDate(today.getDate() - (34 - i));
    return d.toISOString().slice(0, 10);
  });
  const trained = new Set(sessions.map(s => s.date));
  const sessionByDate = {};
  sessions.forEach(s => { sessionByDate[s.date] = s; });

  return (
    <div className="card" style={{ padding: '14px 16px' }}>
      <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginBottom: 10, letterSpacing: 0.5 }}>ÚLTIMOS 35 DÍAS</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
        {['L','M','M','J','V','S','D'].map(d => (
          <p key={d} style={{ fontSize: 9, color: 'var(--muted)', textAlign: 'center', fontWeight: 600 }}>{d}</p>
        ))}
        {days.map(d => {
          const s = sessionByDate[d];
          const color = s ? dayColor(s.day_name) : null;
          const isToday = d === today.toISOString().slice(0,10);
          return (
            <div key={d} title={s ? `${d} · ${s.day_name}` : d} style={{
              height: 28, borderRadius: 6,
              background: color ? `${color}cc` : 'var(--bg)',
              border: isToday ? '2px solid var(--coral)' : '2px solid transparent',
              transition: 'transform 0.1s',
            }} />
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 10 }}>
        {Object.entries(DAY_COLORS).slice(0,7).map(([day, color]) => (
          <div key={day} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <div style={{ width: 10, height: 10, borderRadius: 3, background: color }} />
            <span style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'capitalize' }}>{day}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const BIO_METRICS = [
  { key: 'weight_kg',          label: 'Peso',                unit: 'kg',   color: '#457B9D' },
  { key: 'bmi',                label: 'IMC',                 unit: '',     color: '#9B5DE5' },
  { key: 'body_fat_pct',       label: '% Grasa corporal',    unit: '%',    color: '#FF6B6B' },
  { key: 'body_fat_kg',        label: 'Peso de grasa',       unit: 'kg',   color: '#F4A261' },
  { key: 'muscle_mass_kg',     label: 'Peso muscular',       unit: 'kg',   color: '#06D6A0' },
  { key: 'skeletal_muscle_kg', label: 'Músculo esquelético', unit: 'kg',   color: '#2A9D8F' },
  { key: 'body_water_pct',     label: '% Agua corporal',     unit: '%',    color: '#00BBF9' },
  { key: 'visceral_fat',       label: 'Grasa visceral',      unit: '',     color: '#E76F51' },
  { key: 'bmr_kcal',           label: 'Metabolismo basal',   unit: 'kcal', color: '#FF9F1C' },
  { key: 'calorie_target',     label: 'Calorías objetivo',   unit: 'kcal', color: '#F15BB5' },
];

function BioCharts({ data }) {
  const sorted = [...data].reverse();
  if (sorted.length < 2) return null;

  const pts = sorted.map(b => ({
    date: b.logged_at ? b.logged_at.slice(5, 10).replace('-', '/') : '',
    ...Object.fromEntries(BIO_METRICS.map(m => [m.key, b[m.key] != null ? Number(b[m.key]) : null])),
  }));

  const active = BIO_METRICS.filter(m => pts.filter(p => p[m.key] != null).length >= 2);
  if (active.length === 0) return null;

  return (
    <div style={{ marginBottom: 20 }}>
      <p style={{ fontWeight: 700, fontSize: 15, marginBottom: 12 }}>📈 Progreso</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {active.map(m => {
          const vals = pts.filter(p => p[m.key] != null);
          const first = vals[0][m.key];
          const last  = vals[vals.length - 1][m.key];
          const diff  = +(last - first).toFixed(2);
          const isGood = (m.key === 'muscle_mass_kg' || m.key === 'skeletal_muscle_kg' || m.key === 'body_water_pct' || m.key === 'bmr_kcal') ? diff >= 0 : diff <= 0;
          const diffColor = diff === 0 ? 'var(--muted)' : isGood ? '#16a34a' : '#dc2626';
          const minVal = Math.min(...vals.map(v => v[m.key]));
          const maxVal = Math.max(...vals.map(v => v[m.key]));
          const pad = (maxVal - minVal) * 0.15 || 1;
          return (
            <div key={m.key} className="card" style={{ padding: '12px 12px 6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 2 }}>
                <p style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>{m.label}</p>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                <span style={{ fontSize: 20, fontWeight: 800 }}>{last}<span style={{ fontSize: 12, fontWeight: 400, marginLeft: 2 }}>{m.unit}</span></span>
                <span style={{ fontSize: 12, fontWeight: 700, color: diffColor }}>{diff > 0 ? '+' : ''}{diff}{m.unit ? ' ' + m.unit : ''}</span>
              </div>
              <ResponsiveContainer width="100%" height={56}>
                <AreaChart data={vals} margin={{ top: 2, right: 4, left: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id={`g-${m.key}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={m.color} stopOpacity={0.25} />
                      <stop offset="95%" stopColor={m.color} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <YAxis domain={[minVal - pad, maxVal + pad]} hide />
                  <XAxis dataKey="date" hide />
                  <Tooltip
                    contentStyle={{ fontSize: 11, padding: '4px 8px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)' }}
                    formatter={(v) => [`${v} ${m.unit}`, m.label]}
                    labelStyle={{ color: 'var(--muted)', fontSize: 10 }}
                  />
                  <Area type="monotone" dataKey={m.key} stroke={m.color} strokeWidth={2} fill={`url(#g-${m.key})`} dot={{ r: 3, fill: m.color, strokeWidth: 0 }} activeDot={{ r: 4 }} connectNulls />
                </AreaChart>
              </ResponsiveContainer>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 2 }}>
                <span style={{ fontSize: 9, color: 'var(--muted)' }}>{vals[0].date}</span>
                <span style={{ fontSize: 9, color: 'var(--muted)' }}>{vals[vals.length-1].date}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BioRow({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)', fontSize: 14 }}>
      <span style={{ color: 'var(--muted)' }}>{label}</span>
      <span style={{ fontWeight: 700 }}>{value}</span>
    </div>
  );
}

function SessionCard({ session, prevSession, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const [expanded, setExpanded] = useState({});
  const dateLabel = new Date(`${session.date}T00:00:00`).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
  const isFree = session.type === 'free';
  const color = dayColor(session.day_name);

  // Build prev weight map
  const prevWeights = {};
  if (prevSession) {
    prevSession.exercises.forEach(ex => { prevWeights[ex.name] = ex.max_weight; });
  }

  function progressBadge(exName, maxWeight) {
    const prev = prevWeights[exName];
    if (!prev || !maxWeight) return null;
    const diff = parseFloat(maxWeight) - parseFloat(prev);
    if (Math.abs(diff) < 0.1) return { icon: '→', color: '#6b7280', label: 'igual' };
    if (diff > 0) return { icon: '↑', color: '#059669', label: `+${diff.toFixed(1)}kg` };
    return { icon: '↓', color: '#dc2626', label: `${diff.toFixed(1)}kg` };
  }

  return (
    <div style={{
      borderRadius: 18, overflow: 'hidden',
      boxShadow: '0 2px 12px rgba(0,0,0,0.06)',
      border: '1px solid var(--border)',
      background: 'var(--card)',
    }}>
      {/* Header con color del día */}
      <div onClick={() => setOpen(o => !o)} style={{ background: color, padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
        <div>
          <p style={{ fontWeight: 800, fontSize: 15, color: '#fff', textTransform: 'capitalize' }}>{dateLabel}</p>
          <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.8)', marginTop: 2, fontWeight: 600 }}>
            {isFree ? '🆓 Entrenamiento libre' : session.day_name} · {session.exercises.length} ejercicios
          </p>
          {session.note && <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.7)', marginTop: 2, fontStyle: 'italic' }}>"{session.note}"</p>}
        </div>
        <span style={{ color: 'rgba(255,255,255,0.8)', fontSize: 18 }}>{open ? '▲' : '▼'}</span>
      </div>

      {/* Ejercicios */}
      {open && <div style={{ padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {session.exercises.map((ex, i) => {
          const isOpen = expanded[i];
          const badge = progressBadge(ex.name, ex.max_weight);
          const hasSets = ex.sets?.length > 0;

          let detail = '';
          if (ex.type === 'cardio') detail = ex.duration_mins ? `${ex.duration_mins} min` : '';
          else if (ex.type === 'time') detail = ex.duration_secs ? `${ex.sets || 1}×${ex.duration_secs}seg` : '';
          else if (ex.max_weight) detail = `${parseFloat(ex.max_weight)}kg × ${ex.reps ?? '—'}`;

          return (
            <div key={i}>
              <div onClick={() => hasSets && setExpanded(p => ({ ...p, [i]: !p[i] }))}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px',
                  borderRadius: 10, background: isOpen ? `${color}12` : 'var(--bg)',
                  cursor: hasSets ? 'pointer' : 'default', transition: 'background 0.15s' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 13, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {ex.name}
                    {ex.added_by_client && <span style={{ fontSize: 10, fontWeight: 800, color: '#7C3AED', background: '#7C3AED18', padding: '1px 6px', borderRadius: 6, marginLeft: 6 }}>agregado</span>}
                    {ex.has_extra_sets && <span style={{ fontSize: 10, fontWeight: 800, color: '#FF6B4A', background: '#FF6B4A18', padding: '1px 6px', borderRadius: 6, marginLeft: 6 }}>+series</span>}
                    {ex.has_isometry && <span style={{ fontSize: 10, fontWeight: 800, color: '#0891B2', background: '#0891B218', padding: '1px 6px', borderRadius: 6, marginLeft: 6 }}>⏱️</span>}
                  </p>
                  {detail && <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 1 }}>{detail}</p>}
                </div>
                {badge && (
                  <span style={{ fontSize: 11, fontWeight: 800, color: badge.color,
                    background: `${badge.color}15`, padding: '2px 7px', borderRadius: 6, flexShrink: 0 }}>
                    {badge.icon} {badge.label}
                  </span>
                )}
                {hasSets && <span style={{ fontSize: 11, color: 'var(--muted)', flexShrink: 0 }}>{isOpen ? '▲' : '▼'}</span>}
              </div>
              {isOpen && hasSets && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', padding: '6px 10px 4px' }}>
                  {ex.sets.map((s, j) => {
                    const w = s.weight ?? s.weight_kg;
                    const reps = s.reps ?? s.reps_done;
                    const dur = s.duration_secs;
                    const hasReps = reps != null && reps !== '';
                    const hasDur = dur != null && dur !== '';
                    const parts = [];
                    if (hasReps) parts.push(`× ${reps}`);
                    if (hasDur) parts.push(`${dur}s`);
                    const prefix = hasDur && !hasReps ? '⏱️ ' : `S${s.set ?? j+1}: `;
                    return (
                      <span key={j} style={{ fontSize: 12, background: `${color}18`, color: color,
                        padding: '3px 10px', borderRadius: 6, fontWeight: 700 }}>
                        {prefix}{w != null && w !== '' ? `${w}kg` : '—kg'}{parts.length ? ' ' + parts.join(' · ') : ''}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>}
    </div>
  );
}

// Indicaciones & Suplementación — una lista por persona. Momentos: menú común + "Otro…" (híbrido).
const _suppInp = { padding: '10px', borderRadius: 8, border: '1px solid var(--border)', fontSize: 16, width: '100%', boxSizing: 'border-box' };
const SUPP_MOMENTS = ['En ayunas', 'Antes de Cardio', 'Antes de Entreno', 'Durante el Entreno', 'Post-Entreno', 'Con el desayuno', 'Con el almuerzo', 'Con la cena', 'Antes de dormir'];
function SupplementsEditor({ clientId }) {
  const [rows, setRows]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);
  const [msg, setMsg]         = useState('');

  useEffect(() => {
    api.trainer.getSupplements(clientId)
      // _custom: true si el momento no está en la lista común (se escribió a mano)
      .then(r => setRows((r.supplements || []).map(s => ({ ...s, _custom: !!s.moment && !SUPP_MOMENTS.includes(s.moment) }))))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, [clientId]);

  const update    = (i, field, val) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, [field]: val } : r)));
  const addRow    = () => setRows(rs => [...rs, { moment: '', item: '', dose: '' }]);
  const removeRow = (i) => setRows(rs => rs.filter((_, j) => j !== i));
  const move      = (i, dir) => setRows(rs => {
    const j = i + dir; if (j < 0 || j >= rs.length) return rs;
    const n = [...rs]; [n[i], n[j]] = [n[j], n[i]]; return n;
  });

  async function save() {
    setSaving(true); setMsg('');
    try {
      const clean = rows.filter(r => (r.moment || '').trim() && (r.item || '').trim());
      await api.trainer.saveSupplements(clientId, clean);
      setRows(clean);
      setMsg('✅ Guardado');
    } catch (e) { setMsg('❌ ' + e.message); }
    setSaving(false);
    setTimeout(() => setMsg(''), 2500);
  }

  if (loading) return null;

  return (
    <div className="card" style={{ marginTop: 18, padding: 16 }}>
      <p style={{ fontWeight: 800, fontSize: 15, marginBottom: 4 }}>📌 Indicaciones & Suplementación</p>
      <p style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 14 }}>
        Una lista para esta persona — igual todos los días. Los momentos son libres (ej. "Antes de Cardio", "Post-Entreno", "En ayunas").
      </p>

      {rows.length === 0 && (
        <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 12 }}>Aún no hay indicaciones. Agrega la primera fila.</p>
      )}

      {rows.map((r, i) => (
        <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 10, marginBottom: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)' }}>#{i + 1}</span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button onClick={() => move(i, -1)} disabled={i === 0} style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 14, opacity: i === 0 ? 0.3 : 1 }}>▲</button>
              <button onClick={() => move(i, 1)} disabled={i === rows.length - 1} style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 14, opacity: i === rows.length - 1 ? 0.3 : 1 }}>▼</button>
              <button onClick={() => removeRow(i)} style={{ border: 'none', background: 'transparent', color: '#E05252', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>× Quitar</button>
            </div>
          </div>
          <select
            value={r._custom ? '__other__' : (r.moment || '')}
            onChange={e => {
              if (e.target.value === '__other__') setRows(rs => rs.map((x, j) => (j === i ? { ...x, moment: '', _custom: true } : x)));
              else setRows(rs => rs.map((x, j) => (j === i ? { ...x, moment: e.target.value, _custom: false } : x)));
            }}
            style={_suppInp}
          >
            <option value="">— Elige el momento —</option>
            {SUPP_MOMENTS.map(m => <option key={m} value={m}>{m}</option>)}
            <option value="__other__">Otro… (escribir)</option>
          </select>
          {r._custom && (
            <input value={r.moment || ''} onChange={e => update(i, 'moment', e.target.value)} autoFocus placeholder="Escribe el momento (ej. Post-Cardio en ayunas)" style={_suppInp} />
          )}
          <input value={r.item || ''} onChange={e => update(i, 'item', e.target.value)} placeholder="Suplemento / alimento (ej. Cafeína + Yohimbine)" style={_suppInp} />
          <input value={r.dose || ''} onChange={e => update(i, 'dose', e.target.value)} placeholder="Dosis / detalle (ej. 200 mg)" style={_suppInp} />
        </div>
      ))}

      <div style={{ display: 'flex', gap: 10, marginTop: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button onClick={addRow} style={{ padding: '9px 14px', borderRadius: 9, border: '1px dashed var(--coral)', background: 'var(--coral-light)', color: 'var(--coral)', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>+ Agregar fila</button>
        <button onClick={save} disabled={saving} style={{ padding: '9px 18px', borderRadius: 9, border: 'none', background: 'var(--coral)', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>{saving ? 'Guardando…' : 'Guardar suplementación'}</button>
        {msg && <span style={{ fontSize: 13, fontWeight: 700 }}>{msg}</span>}
      </div>
    </div>
  );
}

// ── Cierre de ciclo: síntesis del plan activo para armar el siguiente ─────────
function CycleSummaryView({ data }) {
  if (!data) return <div style={{ textAlign: 'center', padding: 48 }}><div className="spinner" style={{ borderTopColor: 'var(--coral)', borderColor: 'var(--border)', width: 28, height: 28 }} /></div>;
  if (!data.hasPlan) return <div className="empty-state"><div className="icon">📅</div><p>El cliente no tiene un plan activo para resumir.</p></div>;

  const { plan, exercises, neverDone, cardio, extras, byDay, effort } = data;
  const fmt = (v, isTime) => isTime ? `${v}s` : `${v}kg`;
  const TREND = {
    up:   { icon: '🟢', label: 'Subió',   color: '#16a34a' },
    flat: { icon: '🟡', label: 'Igual',   color: '#ca8a04' },
    down: { icon: '🔴', label: 'Bajó',    color: '#dc2626' },
  };
  const adhPct = effort.expectedDays ? Math.min(100, Math.round((effort.daysTrained / effort.expectedDays) * 100)) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ background: 'var(--coral-light)', borderRadius: 12, padding: '12px 14px' }}>
        <p style={{ fontWeight: 800, fontSize: 14, color: 'var(--coral)' }}>{plan.name || 'Plan actual'}</p>
        <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{plan.weeksElapsed} semana{plan.weeksElapsed > 1 ? 's' : ''} · {plan.daysPerWeek} días/semana · desde {plan.since}</p>
      </div>

      {/* Esfuerzo vs resultado */}
      <div className="card" style={{ padding: 14 }}>
        <p style={{ fontWeight: 800, fontSize: 14, marginBottom: 10 }}>🥵 Esfuerzo vs. resultado</p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 120, textAlign: 'center', background: '#6366f112', borderRadius: 12, padding: '10px' }}>
            <p style={{ fontSize: 20, fontWeight: 900, color: '#6366f1', lineHeight: 1 }}>{effort.daysTrained}</p>
            <p style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 3 }}>días entrenados{effort.expectedDays ? ` de ~${effort.expectedDays}` : ''}{adhPct != null ? ` (${adhPct}%)` : ''}</p>
          </div>
          <div style={{ flex: 1, minWidth: 120, textAlign: 'center', background: '#16a34a12', borderRadius: 12, padding: '10px' }}>
            <p style={{ fontSize: 20, fontWeight: 900, color: effort.weightDelta == null ? 'var(--muted)' : (effort.weightDelta < 0 ? '#16a34a' : '#dc2626'), lineHeight: 1 }}>
              {effort.weightDelta == null ? '—' : `${effort.weightDelta > 0 ? '+' : ''}${effort.weightDelta} kg`}
            </p>
            <p style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 3 }}>{effort.weightStart != null && effort.weightNow != null ? `${effort.weightStart} → ${effort.weightNow} kg` : 'cambio de peso'}</p>
          </div>
        </div>
        {adhPct != null && adhPct >= 75 && effort.weightDelta != null && Math.abs(effort.weightDelta) < 0.5 && (
          <p style={{ fontSize: 12, color: '#8B6914', background: '#FFF8E8', borderRadius: 8, padding: '8px 10px', marginTop: 10 }}>
            💡 Entrenó juicioso pero el peso casi no se movió. Si el objetivo era bajar/subir, revisa la nutrición antes que la rutina.
          </p>
        )}
      </div>

      {/* Progresión por ejercicio */}
      <div className="card" style={{ padding: 14 }}>
        <p style={{ fontWeight: 800, fontSize: 14, marginBottom: 4 }}>📈 Progresión por ejercicio</p>
        <p style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 12 }}>1ª → última carga del ciclo. La señal de reps sugiere si ajustar el peso.</p>
        {exercises.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--muted)' }}>Sin ejercicios registrados en este ciclo.</p>
        ) : exercises.map((e, i) => {
          const isTime = e.tracking_type === 'time';
          const tr = TREND[e.trend] || TREND.flat;
          return (
            <div key={i} style={{ padding: '9px 0', borderTop: i ? '1px solid var(--border)' : 'none' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <p style={{ fontWeight: 700, fontSize: 13.5 }}>{e.name}</p>
                  <p style={{ fontSize: 11, color: 'var(--muted)' }}>{e.day_name} · {e.sessions} sesion{e.sessions === 1 ? '' : 'es'}</p>
                </div>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: tr.color, flexShrink: 0 }}>{tr.icon} {tr.label}</span>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12.5, color: 'var(--text)' }}>
                  {isTime ? `${e.first}s → ${e.last}s` : `${fmt(e.first)}×${e.first_reps || '—'} → ${fmt(e.last)}×${e.last_reps || '—'}`}
                  <span style={{ color: 'var(--muted)' }}>  ·  máx {fmt(e.max, isTime)}</span>
                </span>
                {e.reps_signal === 'subir' && <span style={{ fontSize: 11, fontWeight: 800, color: '#16a34a', background: '#dcfce7', borderRadius: 20, padding: '2px 8px' }}>⬆️ Súbele peso (hace {e.avg_reps} reps)</span>}
                {e.reps_signal === 'bajar' && <span style={{ fontSize: 11, fontWeight: 800, color: '#dc2626', background: '#fee2e2', borderRadius: 20, padding: '2px 8px' }}>⬇️ Bájale peso (hace {e.avg_reps} reps)</span>}
              </div>
            </div>
          );
        })}
        {neverDone.length > 0 && (
          <div style={{ marginTop: 12, borderTop: '1px solid var(--border)', paddingTop: 10 }}>
            <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginBottom: 6 }}>⚪ No registró nunca ({neverDone.length}) — ¿los quitas o no le gustaron?</p>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {neverDone.map((n, i) => <span key={i} style={{ fontSize: 11.5, color: 'var(--muted)', background: 'var(--bg)', borderRadius: 20, padding: '3px 9px' }}>{n.name}</span>)}
            </div>
          </div>
        )}
      </div>

      {/* Adherencia por día */}
      {byDay.length > 0 && (
        <div className="card" style={{ padding: 14 }}>
          <p style={{ fontWeight: 800, fontSize: 14, marginBottom: 10 }}>📆 Cumplimiento por día</p>
          {byDay.map((d, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '5px 0' }}>
              <span style={{ fontWeight: 600 }}>{d.day_name}</span>
              <span style={{ color: d.done > 0 ? 'var(--text)' : '#dc2626', fontWeight: 700 }}>{d.done > 0 ? `${d.done}×` : 'nunca'}</span>
            </div>
          ))}
        </div>
      )}

      {/* Cardio + extras */}
      <div className="card" style={{ padding: 14 }}>
        <p style={{ fontWeight: 800, fontSize: 14, marginBottom: 10 }}>🏃 Cardio y extras</p>
        <p style={{ fontSize: 13, marginBottom: extras.length ? 10 : 0 }}>
          Cardio: <strong>{cardio.sessions}</strong> sesion{cardio.sessions === 1 ? '' : 'es'} · <strong>{cardio.mins}</strong> min en total
          {cardio.planned_days > 0 ? <span style={{ color: 'var(--muted)' }}>  (plan: {cardio.planned_days} día{cardio.planned_days === 1 ? '' : 's'} con cardio)</span> : ''}
        </p>
        {extras.length > 0 && (
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
            <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginBottom: 6 }}>Ejercicios que agregó el cliente (quizá le gustan):</p>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {extras.map((x, i) => <span key={i} style={{ fontSize: 11.5, fontWeight: 600, background: 'var(--coral-light)', color: 'var(--coral)', borderRadius: 20, padding: '3px 9px' }}>{x.name} · {x.times}×</span>)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Gasto calórico real + ritmo + sugerencia de ajuste (estilo MacroFactor). La app sugiere, Lorena decide.
const GOAL_ES = { fat_loss: 'Pérdida de grasa', muscle_gain: 'Ganancia muscular', maintenance: 'Mantenimiento', health: 'Salud general' };
function NutritionInsights({ data }) {
  if (!data) return null;
  const Q = { good: { t: 'Datos confiables', c: '#16a34a' }, medium: { t: 'Datos parciales', c: '#ca8a04' }, low: { t: 'Faltan datos', c: '#dc2626' } };
  const q = Q[data.quality] || Q.low;
  const hasTdee = data.tdee != null;
  const s = data.suggestion;
  const dirMeta = {
    up:   { bg: '#dcfce7', c: '#16a34a', icon: '⬆️' },
    down: { bg: '#fee2e2', c: '#dc2626', icon: '⬇️' },
    hold: { bg: '#f0f0f0', c: '#555',   icon: '✅' },
  };
  const dm = s ? (dirMeta[s.direction] || dirMeta.hold) : null;

  return (
    <div className="card" style={{ marginBottom: 16, padding: 16, borderLeft: '4px solid var(--gold)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
        <p style={{ fontWeight: 800, fontSize: 15 }}>📊 Metabolismo real <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)' }}>· basado en datos</span></p>
        <span style={{ fontSize: 10.5, fontWeight: 700, color: q.c, background: `${q.c}18`, borderRadius: 20, padding: '2px 8px' }}>{q.t}</span>
      </div>

      {!hasTdee ? (
        <p style={{ fontSize: 13, color: 'var(--muted)' }}>
          {data.missing === 'weight'
            ? 'Comida sí tiene registrada, pero faltan medidas de peso: necesita al menos 2 pesadas separadas por varios días para calcular su gasto real.'
            : 'Aún no hay suficiente para calcular su gasto real. Hace falta que registre comida con constancia (~2 semanas) y tenga varias medidas de peso. Mientras tanto, usa tu criterio.'}
        </p>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
            <div style={{ flex: 1, minWidth: 110, textAlign: 'center', background: '#C99A1E12', borderRadius: 12, padding: '10px' }}>
              <p style={{ fontSize: 22, fontWeight: 900, color: '#C99A1E', lineHeight: 1 }}>{data.tdee}</p>
              <p style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>gasto real (kcal/día)</p>
            </div>
            <div style={{ flex: 1, minWidth: 110, textAlign: 'center', background: '#6366f112', borderRadius: 12, padding: '10px' }}>
              <p style={{ fontSize: 22, fontWeight: 900, color: '#6366f1', lineHeight: 1 }}>{data.avgIntake}</p>
              <p style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>come en promedio</p>
            </div>
            <div style={{ flex: 1, minWidth: 110, textAlign: 'center', background: '#16a34a12', borderRadius: 12, padding: '10px' }}>
              <p style={{ fontSize: 22, fontWeight: 900, color: data.rateKgPerWeek < 0 ? '#16a34a' : (data.rateKgPerWeek > 0 ? '#dc2626' : 'var(--muted)'), lineHeight: 1 }}>
                {data.rateKgPerWeek > 0 ? '+' : ''}{data.rateKgPerWeek ?? '—'}
              </p>
              <p style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>kg/semana</p>
            </div>
          </div>

          {s && (
            <div style={{ background: dm.bg, borderRadius: 10, padding: '10px 12px' }}>
              <p style={{ fontSize: 12.5, fontWeight: 700, color: dm.c }}>{dm.icon} Sugerencia ({GOAL_ES[data.goal] || data.goal})</p>
              <p style={{ fontSize: 13, color: '#1A1A1A', marginTop: 3 }}>{s.text}</p>
              {s.suggestedTarget != null && (
                <p style={{ fontSize: 12.5, marginTop: 6, color: '#333' }}>
                  Meta sugerida: <strong>{s.suggestedTarget} kcal</strong>
                  {s.currentTarget ? <span style={{ color: 'var(--muted)' }}> · actual: {s.currentTarget} kcal</span> : ''}
                </p>
              )}
              <p style={{ fontSize: 10.5, color: 'var(--muted)', marginTop: 6 }}>Es una sugerencia según sus datos reales. Tú decides el número final.</p>
            </div>
          )}
          <p style={{ fontSize: 10.5, color: 'var(--muted)', marginTop: 8 }}>Calculado de lo que comió ({data.loggedDays} días registrados) vs. su tendencia de peso (~{data.windowDays} días).</p>
        </>
      )}
    </div>
  );
}
