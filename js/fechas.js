// Fechas en días de calendario de Santiago. Lo usan la web y el buscador.

export const ZONA_HORARIA = 'America/Santiago';
export const VENTANA_DIAS = 30;

const MS_POR_DIA = 86_400_000;

const formatoISO = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const formatoCorto = new Intl.DateTimeFormat('es-CL', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

const formatoMomento = new Intl.DateTimeFormat('es-CL', {
  timeZone: ZONA_HORARIA,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Fecha de hoy en Santiago como "AAAA-MM-DD". */
export function hoyEnSantiago(ahora = new Date()) {
  return formatoISO.format(ahora);
}

/** True si el texto es una fecha "AAAA-MM-DD" que existe en el calendario. */
export function esFechaISO(texto) {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const fecha = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().startsWith(texto);
}

/** Días de calendario entre dos fechas ISO (positivo si `hasta` es posterior). */
export function diasEntre(desde, hasta) {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / MS_POR_DIA);
}

export function sumarDias(iso, dias) {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + dias * MS_POR_DIA).toISOString().slice(0, 10);
}

/** "sáb 9 ene" */
export function fechaCorta(iso) {
  return formatoCorto.format(new Date(`${iso}T00:00:00Z`)).replace(/[.,]/g, '');
}

/** "28 dic 2026, 09:02" a partir de una marca de tiempo, o null si no es válida. */
export function momentoLegible(marca) {
  const fecha = marca ? new Date(marca) : null;
  if (!fecha || Number.isNaN(fecha.getTime())) return null;
  const parte = Object.fromEntries(formatoMomento.formatToParts(fecha).map((p) => [p.type, p.value]));
  return `${parte.day} ${parte.month.replace('.', '')} ${parte.year}, ${parte.hour}:${parte.minute}`;
}
