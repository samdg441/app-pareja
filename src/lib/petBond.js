import { supabase } from './supabase';

const fmt = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const addDays = (date, days) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

/**
 * Amor compartido de la mascota, 0–100, calculado con lo que la pareja ya hace:
 * rutinas de los últimos 7 días (40), citas de la última semana o las dos próximas (30)
 * y toques enviados (30). No hace falta una columna nueva.
 */
export async function loadCoupleBond(coupleId) {
  if (!coupleId) return 0;

  const today = new Date();
  const weekStart = addDays(today, -6);
  const eventFrom = addDays(today, -7);
  const eventTo = addDays(today, 14);

  const { data: profiles, error: profileError } = await supabase
    .from('profiles')
    .select('id, touches')
    .eq('couple_id', coupleId);

  if (profileError) {
    console.warn('No se pudo calcular el amor de la mascota:', profileError);
    return 0;
  }

  const ids = (profiles || []).map((p) => p.id);
  const touchTotal = (profiles || []).reduce((sum, p) => sum + (p.touches || 0), 0);

  let habitDays = 0;
  if (ids.length > 0) {
    const { data: logs, error: logError } = await supabase
      .from('tracker_logs')
      .select('user_id, date, intensity')
      .in('user_id', ids)
      .gte('date', fmt(weekStart))
      .lte('date', fmt(today));

    if (logError) {
      console.warn('No se pudieron leer las rutinas para la mascota:', logError);
    } else {
      habitDays = new Set(
        (logs || [])
          .filter((log) => (log.intensity || 0) > 0)
          .map((log) => `${log.user_id}|${log.date}`)
      ).size;
    }
  }

  const { data: events, error: eventError } = await supabase
    .from('events')
    .select('event_date')
    .eq('couple_id', coupleId)
    .gte('event_date', fmt(eventFrom))
    .lte('event_date', fmt(eventTo));

  if (eventError) {
    console.warn('No se pudieron leer las citas para la mascota:', eventError);
  }

  const partnerCount = Math.max(ids.length, 1);
  const habitScore = Math.round((Math.min(habitDays, partnerCount * 7) / (partnerCount * 7)) * 40);
  const eventScore = Math.min(30, (events || []).length * 10);
  const touchScore = Math.min(30, touchTotal * 2);

  return Math.max(0, Math.min(100, habitScore + eventScore + touchScore));
}
