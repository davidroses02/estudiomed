// =====================================================================
// estudio.js — cálculos para repasar: qué toca hoy, temas flojos, etc.
// ---------------------------------------------------------------------
// Funciones puras, igual que metrics.js: reciben los datos y la hora
// ("ahora", en milisegundos) y devuelven un resultado. Tienen tests.
// =====================================================================
import { claveDe, diaLocal, todosLosItems } from "./metrics.js";
import { tocaHoy, recuerdoHoy } from "./fsrs.js";

const DIA = 86400000;

/** Map "bloque/qid" → pregunta, con todas las preguntas de los bloques. */
export function indicePreguntas(bloques) {
  const m = new Map();
  for (const b of bloques) for (const p of b.preguntas) m.set(claveDe(b.id, p.id), p);
  return m;
}

/** Claves que toca repasar hoy (de preguntas que siguen existiendo), las más olvidadas primero. */
export function pendientesHoy(estados, existentes, ahora) {
  return [...estados]
    .filter(([k, t]) => existentes.has(k) && tocaHoy(t, ahora))
    .sort(([, a], [, b]) => recuerdoHoy(a, ahora) - recuerdoHoy(b, ahora))
    .map(([k]) => k);
}

/** Tarjetas nuevas (vistas por primera vez con flashcards) que ya se han empezado hoy. */
export function nuevasEmpezadasHoy(progreso, ahora) {
  const hoy = diaLocal(ahora);
  const primera = new Map();
  for (const t of progreso.tests) for (const it of t.items) {
    const k = claveDe(it.bloque, it.qid);
    if (!primera.has(k) || t.fecha < primera.get(k)) primera.set(k, t.fecha);
  }
  const empezadas = new Set();
  for (const r of progreso.repasos) {
    if (!primera.has(r.k) || r.f < primera.get(r.k)) primera.set(r.k, r.f);
  }
  for (const r of progreso.repasos) if (diaLocal(r.f) === hoy && primera.get(r.k) === r.f) empezadas.add(r.k);
  return empezadas.size;
}

/** Preguntas que no has visto nunca (ni en tests ni en flashcards). */
export function sinVer(preguntas, estados) {
  return preguntas.filter((p) => !estados.has(claveDe(p.bloque, p.id)));
}

/** Preguntas respondidas o repasadas hoy (para el objetivo diario). */
export function actividadHoy(progreso, ahora) {
  const hoy = diaLocal(ahora);
  const tests = progreso.tests.filter((t) => diaLocal(t.fecha) === hoy).reduce((s, t) => s + t.items.length, 0);
  return tests + progreso.repasos.filter((r) => diaLocal(r.f) === hoy).length;
}

/**
 * Dominio de cada tema de un bloque:
 *   recuerdo:  media de lo que recordarías HOY de las preguntas vistas (0-100)
 *   vistas:    cuántas has visto alguna vez, de "total"
 *   nivel:     "dominado" | "camino" | "flojo" | "nuevo"
 * Dominado pide las dos cosas: recordar mucho (≥ 85 %) y haber visto
 * al menos el 60 % del tema. Así un tema con 3 preguntas vistas de 40
 * no sale como dominado.
 */
export function dominioPorTema(preguntas, estados, ahora) {
  const temas = new Map();
  for (const p of preguntas) {
    const nombre = p.tema || "Sin tema";
    if (!temas.has(nombre)) temas.set(nombre, { tema: nombre, total: 0, vistas: 0, suma: 0 });
    const t = temas.get(nombre);
    t.total++;
    const tarjeta = estados.get(claveDe(p.bloque, p.id));
    if (tarjeta) { t.vistas++; t.suma += recuerdoHoy(tarjeta, ahora); }
  }
  return [...temas.values()].map((t) => {
    const recuerdo = t.vistas ? (t.suma / t.vistas) * 100 : null;
    const cobertura = (t.vistas / t.total) * 100;
    let nivel = "nuevo";
    if (recuerdo != null) nivel = recuerdo >= 85 && cobertura >= 60 ? "dominado" : recuerdo >= 65 ? "camino" : "flojo";
    return { tema: t.tema, total: t.total, vistas: t.vistas, cobertura, recuerdo, nivel };
  });
}

/** Los n temas empezados con menos recuerdo, de todos los bloques. */
export function temasMasOlvidados(bloques, estados, ahora, n = 3) {
  return bloques
    .flatMap((b) => dominioPorTema(b.preguntas, estados, ahora).map((t) => ({ ...t, bloque: b.id, titulo: b.titulo })))
    .filter((t) => t.recuerdo != null)
    .sort((a, b) => a.recuerdo - b.recuerdo)
    .slice(0, n);
}

/**
 * Preguntas para practicar unos temas concretos: primero las que más
 * se te olvidan y luego las que no has visto.
 *   temas: [{ bloque, tema }]
 */
export function preguntasDeTemas(bloques, estados, temas, ahora, n = 20, azar = Math.random) {
  const quiero = new Set(temas.map((t) => `${t.bloque}|${t.tema}`));
  const lista = bloques.flatMap((b) => b.preguntas).filter((p) => quiero.has(`${p.bloque}|${p.tema || "Sin tema"}`));
  const vistas = lista.filter((p) => estados.has(claveDe(p.bloque, p.id)))
    .sort((a, b) => recuerdoHoy(estados.get(claveDe(a.bloque, a.id)), ahora) - recuerdoHoy(estados.get(claveDe(b.bloque, b.id)), ahora));
  const nuevas = mezclar(lista.filter((p) => !estados.has(claveDe(p.bloque, p.id))), azar);
  return mezclar([...vistas.slice(0, Math.ceil(n * 0.6)), ...nuevas].slice(0, n), azar)
    .map((p) => ({ bloque: p.bloque, qid: p.id }));
}

/**
 * Test mixto (práctica intercalada): mezcla bloques y temas.
 * Unas 7 de cada 10 son preguntas que ya has visto y se te están
 * olvidando (lo intercalado funciona mejor cuando ya conoces el
 * material); el resto, preguntas nuevas de los bloques empezados.
 */
export function testMixto(bloques, estados, ahora, n = 20, azar = Math.random) {
  const todas = bloques.flatMap((b) => b.preguntas);
  const empezados = new Set(todas.filter((p) => estados.has(claveDe(p.bloque, p.id))).map((p) => p.bloque));
  const vistas = todas.filter((p) => estados.has(claveDe(p.bloque, p.id)))
    .map((p) => ({ p, r: recuerdoHoy(estados.get(claveDe(p.bloque, p.id)), ahora) }))
    .sort((a, b) => a.r - b.r)
    .map(({ p }) => p);
  const nuevas = mezclar(todas.filter((p) => empezados.has(p.bloque) && !estados.has(claveDe(p.bloque, p.id))), azar);
  const cuantasVistas = Math.min(vistas.length, Math.round(n * 0.7));
  // De las vistas cogemos entre las más olvidadas, pero con algo de azar
  const elegidas = mezclar(vistas.slice(0, cuantasVistas * 2), azar).slice(0, cuantasVistas);
  const lista = [...elegidas, ...nuevas.slice(0, n - elegidas.length)];
  return intercalar(mezclar(lista, azar)).map((p) => ({ bloque: p.bloque, qid: p.id }));
}

/** Evita, si se puede, dos preguntas seguidas del mismo tema. */
function intercalar(lista) {
  const r = [...lista];
  for (let i = 1; i < r.length; i++) {
    if (r[i].tema && r[i].tema === r[i - 1].tema) {
      const j = r.findIndex((p, k) => k > i && p.tema !== r[i - 1].tema);
      if (j > 0) [r[i], r[j]] = [r[j], r[i]];
    }
  }
  return r;
}

function mezclar(lista, azar) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------------------------------------------------------------
// Seguridad al responder («Lo sé» / «Dudo» / «Ni idea»)
// ---------------------------------------------------------------------
export const SEGURIDADES = [
  { id: "se", nombre: "Lo sé", corto: "seguro" },
  { id: "duda", nombre: "Dudo", corto: "entre dos" },
  { id: "nidea", nombre: "Ni idea", corto: "a ciegas" },
];

/**
 * Las cuatro casillas: lo que sabes de verdad.
 *   dominado: acertaste y estabas segura
 *   suerte:   acertaste dudando o a ciegas
 *   errorSeguro: fallaste estando segura (¡lo más importante de repasar!)
 *   aprender: fallaste y ya dudabas
 * Solo cuentan las respondidas con la seguridad marcada.
 */
export function matrizSeguridad(items) {
  const m = { dominado: 0, suerte: 0, errorSeguro: 0, aprender: 0, total: 0 };
  for (const it of items) {
    if (it.eleccion == null || !it.seguridad) continue;
    const ok = it.eleccion === it.correcta, seguro = it.seguridad === "se";
    m[ok ? (seguro ? "dominado" : "suerte") : (seguro ? "errorSeguro" : "aprender")]++;
    m.total++;
  }
  return m;
}

/**
 * ¿Te conviene arriesgar? Para cada nivel de seguridad: cuántas,
 * % de acierto y puntos que aporta de media cada respuesta en el MIR
 * (acierto +1, fallo −1/3). Dejarla en blanco aporta 0.
 */
export function estrategiaMIR(items) {
  return SEGURIDADES.map((s) => {
    const lista = items.filter((it) => it.eleccion != null && it.seguridad === s.id);
    const ok = lista.filter((it) => it.eleccion === it.correcta).length;
    const n = lista.length;
    return { ...s, n, acierto: n ? (ok / n) * 100 : null, puntos: n ? (ok - (n - ok) / 3) / n : null };
  });
}

/** Todos los items con seguridad marcada de toda la historia. */
export function itemsConSeguridad(tests) {
  return todosLosItems(tests).filter((it) => it.seguridad);
}

/**
 * Entradas del cuaderno de errores: preguntas cuya última respuesta fue
 * un fallo, más las marcadas y las que tienen nota.
 * Devuelve [{ k, bloque, qid, ultimo (item), fallos, errorSeguro, marcada, nota }]
 * ordenadas: lo más reciente primero.
 */
export function cuadernoErrores(progreso, existentes) {
  const ultimo = new Map(), fallos = new Map(), cuando = new Map();
  const tests = [...progreso.tests].sort((a, b) => a.fecha.localeCompare(b.fecha));
  for (const t of tests) for (const it of t.items) {
    const k = claveDe(it.bloque, it.qid);
    if (it.eleccion == null) continue;
    ultimo.set(k, it);
    cuando.set(k, t.fecha);
    if (it.eleccion !== it.correcta) fallos.set(k, (fallos.get(k) || 0) + 1);
  }
  const marcadas = new Set(Object.entries(progreso.marcadas).filter(([, v]) => v.on).map(([k]) => k));
  const notas = new Map(Object.entries(progreso.notas).filter(([, v]) => v.texto).map(([k, v]) => [k, v.texto]));
  const claves = new Set([...[...ultimo].filter(([, it]) => it.eleccion !== it.correcta).map(([k]) => k), ...marcadas, ...notas.keys()]);
  return [...claves].filter((k) => existentes.has(k)).map((k) => {
    const it = ultimo.get(k) || null;
    const fallada = Boolean(it && it.eleccion !== it.correcta);
    const [bloque, ...resto] = k.split("/");
    return {
      k, bloque, qid: resto.join("/"), ultimo: it, fallada,
      fallos: fallos.get(k) || 0,
      errorSeguro: fallada && it.seguridad === "se",
      marcada: marcadas.has(k),
      nota: notas.get(k) || "",
      fecha: [cuando.get(k), progreso.marcadas[k]?.f, progreso.notas[k]?.f].filter(Boolean).sort().pop() || "",
    };
  }).sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export { DIA };
