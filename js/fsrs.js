// =====================================================================
// fsrs.js — el "calendario de repaso" (repetición espaciada)
// ---------------------------------------------------------------------
// Usa FSRS-5, el algoritmo libre que trae Anki desde la versión 23.10.
// Para cada pregunta guarda dos números:
//   s (estabilidad): cuántos días tarda el recuerdo en bajar al 90 %
//   d (dificultad):  de 1 (fácil) a 10 (difícil)
// Cada vez que la repasas, s y d cambian según lo bien que la sabías, y
// la siguiente fecha de repaso es el día en que, según el modelo, la
// probabilidad de recordarla bajaría al 90 %.
//
// Notas (como en Anki):  1 = Otra vez · 2 = Difícil · 3 = Bien · 4 = Fácil
//
// Las respuestas de los TESTS también cuentan como repaso:
//   fallo o en blanco           → 1
//   acierto con «Ni idea»       → 1 (fue suerte: hay que aprenderla)
//   acierto con «Dudo»          → 2
//   acierto con «Lo sé» o sin marcar la seguridad → 3
//
// Todo son funciones puras (sin localStorage ni "hoy" escondido): el
// estado de cada tarjeta se CALCULA repasando la lista de eventos.
// =====================================================================

// Parámetros por defecto de FSRS-5
const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192,
           1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const DECAY = -0.5;
const FACTOR = 19 / 81;            // con estos dos valores, R(s días) = 90 %
export const RETENCION = 0.9;      // queremos acordarnos del 90 %
export const MAX_DIAS = 180;      // como mucho, medio año sin verla
const DIA = 86400000;
const REAPRENDER_MS = 10 * 60000;  // "Otra vez" → vuelve en 10 minutos

const limitar = (x, a, b) => Math.min(b, Math.max(a, x));
const d0 = (g) => limitar(W[4] - Math.exp(W[5] * (g - 1)) + 1, 1, 10);

/** Probabilidad (0-1) de recordar una tarjeta después de t días. */
export function recuerdo(t, s) {
  return Math.pow(1 + FACTOR * Math.max(0, t) / s, DECAY);
}

/** Días hasta que el recuerdo baja a la retención buscada. */
function diasPara(s) {
  return (s / FACTOR) * (Math.pow(RETENCION, 1 / DECAY) - 1);
}

function nuevaDificultad(d, g) {
  const delta = -W[6] * (g - 3);
  const lineal = d + (delta * (10 - d)) / 9;
  return limitar(W[7] * d0(4) + (1 - W[7]) * lineal, 1, 10);
}

/** Medianoche local del día de "ms" (para contar días de calendario). */
function inicioDia(ms) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}
const diasEntre = (a, b) => Math.round((inicioDia(b) - inicioDia(a)) / DIA);

/** Nueva estabilidad y dificultad tras responder con la nota g. */
function memoria(tarjeta, g, ahora) {
  if (!tarjeta) return { s: W[g - 1], d: d0(g) };
  const { s, d } = tarjeta;
  const t = diasEntre(tarjeta.ultima, ahora);
  const dn = nuevaDificultad(d, g);
  if (t === 0) {
    // mismo día: repaso "a corto plazo"
    return { s: Math.max(0.1, s * Math.exp(W[17] * (g - 3 + W[18]))), d: dn };
  }
  const r = recuerdo(t, s);
  if (g === 1) {
    const olvido = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp((1 - r) * W[14]);
    return { s: Math.max(0.1, Math.min(olvido, s / Math.exp(W[17] * W[18]))), d: dn };
  }
  const dificil = g === 2 ? W[15] : 1;
  const facil = g === 4 ? W[16] : 1;
  const crece = Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp((1 - r) * W[10]) - 1) * dificil * facil;
  return { s: s * (1 + crece), d: dn };
}

/**
 * Los cuatro resultados posibles de repasar ahora una tarjeta (o una
 * nueva, si tarjeta es null). Devuelve { 1: {...}, 2, 3, 4 } con
 * s, d y "dias" (0 para "Otra vez", que vuelve en 10 minutos).
 * Garantiza Difícil ≤ Bien < Fácil, como en Anki.
 */
export function opciones(tarjeta, ahora) {
  const r = {};
  for (const g of [1, 2, 3, 4]) {
    const m = memoria(tarjeta, g, ahora);
    r[g] = { ...m, dias: g === 1 ? 0 : limitar(Math.round(diasPara(m.s)), 1, MAX_DIAS) };
  }
  r[2].dias = Math.min(r[2].dias, r[3].dias);
  r[3].dias = Math.min(MAX_DIAS, Math.max(r[3].dias, r[2].dias + (tarjeta ? 1 : 0)));
  r[4].dias = Math.min(MAX_DIAS, Math.max(r[4].dias, r[3].dias + 1));
  return r;
}

/** Aplica un repaso con nota g en el instante "ahora" (ms). */
export function repasar(tarjeta, g, ahora) {
  const o = opciones(tarjeta, ahora)[g];
  const vence = g === 1 ? ahora + REAPRENDER_MS : inicioDia(ahora) + o.dias * DIA;
  return {
    s: o.s, d: o.d, ultima: ahora, vence,
    repasos: (tarjeta?.repasos || 0) + 1,
    olvidos: (tarjeta?.olvidos || 0) + (g === 1 && tarjeta ? 1 : 0),
    nota: g,
  };
}

/** Nota FSRS de una respuesta de test. */
export function notaDeTest(item) {
  if (item.eleccion == null || item.eleccion !== item.correcta) return 1;
  if (item.seguridad === "nidea") return 1;
  if (item.seguridad === "duda") return 2;
  return 3;
}

/**
 * Todos los eventos de repaso, en orden: respuestas de tests y notas de
 * flashcards. Devuelve [{ k: "bloque/qid", t: ms, g: 1-4 }].
 */
export function eventos(progreso) {
  const lista = [];
  for (const test of progreso.tests || []) {
    const base = Date.parse(test.fecha);
    test.items.forEach((it, i) => lista.push({ k: `${it.bloque}/${it.qid}`, t: base + i, g: notaDeTest(it) }));
  }
  for (const r of progreso.repasos || []) lista.push({ k: r.k, t: Date.parse(r.f), g: r.g });
  return lista.filter((e) => Number.isFinite(e.t)).sort((a, b) => a.t - b.t);
}

/** Map "bloque/qid" → tarjeta, calculado repasando todos los eventos. */
export function estadosTarjetas(progreso) {
  const estados = new Map();
  for (const e of eventos(progreso)) estados.set(e.k, repasar(estados.get(e.k) || null, e.g, e.t));
  return estados;
}

/** Recuerdo (0-1) de una tarjeta hoy. */
export function recuerdoHoy(tarjeta, ahora) {
  return recuerdo((ahora - tarjeta.ultima) / DIA, tarjeta.s);
}

/** ¿Toca repasarla hoy? (vence antes de que acabe el día) */
export function tocaHoy(tarjeta, ahora) {
  return tarjeta.vence < inicioDia(ahora) + DIA;
}

/** "10 min", "1 día", "9 días", "3 meses" */
export function textoIntervalo(dias) {
  if (dias === 0) return "10 min";
  if (dias === 1) return "1 día";
  if (dias < 45) return `${dias} días`;
  const meses = Math.round(dias / 30);
  return meses === 1 ? "1 mes" : `${meses} meses`;
}

/** Cuántas tarjetas vencen cada uno de los próximos n días (hoy incluido). */
export function prevision(estados, ahora, n = 7) {
  const hoy = inicioDia(ahora);
  const cuenta = Array(n).fill(0);
  for (const t of estados.values()) {
    const i = Math.max(0, Math.floor((t.vence - hoy) / DIA));
    if (i < n) cuenta[i]++;
  }
  return cuenta;
}
