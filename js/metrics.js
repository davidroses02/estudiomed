// =====================================================================
// metrics.js — todas las métricas, como funciones "puras"
// ---------------------------------------------------------------------
// "Pura" = recibe datos y devuelve un resultado, sin leer localStorage,
// sin tocar la página y sin depender de la hora (la fecha "hoy" se pasa
// como parámetro). Ventaja: se pueden probar con tests automáticos
// (mira tests/metrics.test.mjs).
//
// Vocabulario:
//   item     = una pregunta dentro de un test ya hecho
//              { bloque, qid, parte, tema, eleccion (1-4 o null), correcta (1-4) }
//   eleccion = null  → la dejó en blanco
// =====================================================================

/** Identificador único de una pregunta: "bloque/qid". */
export const claveDe = (bloque, qid) => `${bloque}/${qid}`;

/**
 * Cuenta aciertos, fallos y blancos y calcula dos porcentajes:
 *  - acierto: aciertos / respondidas (los blancos no cuentan)
 *  - neta:    como puntúa el MIR, cada fallo resta 1/3 de acierto:
 *             (aciertos − fallos ÷ 3) / total de preguntas
 */
export function puntuar(items) {
  let ok = 0, bad = 0, blank = 0;
  for (const it of items) {
    if (it.eleccion == null) blank++;
    else if (it.eleccion === it.correcta) ok++;
    else bad++;
  }
  const n = items.length;
  const respondidas = ok + bad;
  return {
    n, ok, bad, blank,
    acierto: respondidas ? (ok / respondidas) * 100 : null,
    neta: n ? ((ok - bad / 3) / n) * 100 : null,
  };
}

/** Junta los items de todos los tests, añadiendo a cada uno la fecha de su test. */
export function todosLosItems(tests) {
  return tests.flatMap((t) => t.items.map((it) => ({ ...it, fecha: t.fecha })));
}

/**
 * Estado de cada pregunta según su ÚLTIMA respuesta (los blancos no cuentan):
 *   Map "bloque/qid" → { veces, aciertos, ultima: "ok" | "bad" }
 * Una pregunta que no está en el Map no se ha respondido nunca.
 */
export function estadoPreguntas(tests) {
  const estado = new Map();
  // Ordenamos por fecha para que "última" sea de verdad la última.
  const ordenados = [...tests].sort((a, b) => a.fecha.localeCompare(b.fecha));
  for (const t of ordenados) {
    for (const it of t.items) {
      if (it.eleccion == null) continue;
      const k = claveDe(it.bloque, it.qid);
      const e = estado.get(k) || { veces: 0, aciertos: 0, ultima: null };
      const acierta = it.eleccion === it.correcta;
      e.veces++;
      if (acierta) e.aciertos++;
      e.ultima = acierta ? "ok" : "bad";
      estado.set(k, e);
    }
  }
  return estado;
}

/**
 * Agrupa items por un campo ("parte", "tema"…) y puntúa cada grupo.
 * Devuelve [{ clave, ...puntuar }] en el orden en que aparecen.
 */
export function agrupar(items, campo) {
  const grupos = new Map();
  for (const it of items) {
    const k = it[campo] || "Sin tema";
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(it);
  }
  return [...grupos].map(([clave, lista]) => ({ clave, ...puntuar(lista) }));
}

/** Fecha local "AAAA-MM-DD" (no UTC: a las 00:30 en España ya es "hoy"). */
export function diaLocal(fecha) {
  const d = new Date(fecha);
  const dos = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

function diaAnterior(dia) {
  const [a, m, d] = dia.split("-").map(Number);
  return diaLocal(new Date(a, m - 1, d - 1));
}

/**
 * Racha de días seguidos con al menos un test.
 * - actual: cuenta hacia atrás desde hoy (o desde ayer, si hoy aún no
 *   ha estudiado: la racha no se "rompe" hasta que acaba el día).
 * - record: la racha más larga de todas.
 */
export function racha(tests, hoy = new Date()) {
  const dias = new Set(tests.map((t) => diaLocal(t.fecha)));
  let actual = 0;
  let dia = diaLocal(hoy);
  if (!dias.has(dia)) dia = diaAnterior(dia);
  while (dias.has(dia)) { actual++; dia = diaAnterior(dia); }

  let record = 0, seguidos = 0, previo = null;
  for (const d of [...dias].sort()) {
    seguidos = previo && diaAnterior(d) === previo ? seguidos + 1 : 1;
    record = Math.max(record, seguidos);
    previo = d;
  }
  return { actual, record };
}

/**
 * Resumen de UN bloque.
 *   preguntas: todas las preguntas del bloque [{ bloque, id, parte, tema }]
 *   tests:     todos los tests guardados
 */
export function resumenBloque(preguntas, tests) {
  const estado = estadoPreguntas(tests);
  const claves = new Set(preguntas.map((p) => claveDe(p.bloque, p.id)));
  const items = todosLosItems(tests).filter((it) => claves.has(claveDe(it.bloque, it.qid)));

  const hechasDe = (lista) => lista.filter((p) => estado.has(claveDe(p.bloque, p.id))).length;
  const hechas = hechasDe(preguntas);

  const porParte = {};
  for (const p of preguntas) porParte[p.parte] ||= [];
  for (const p of preguntas) porParte[p.parte].push(p);
  for (const [parte, lista] of Object.entries(porParte)) {
    const itemsParte = items.filter((it) => it.parte === parte);
    porParte[parte] = {
      total: lista.length,
      hechas: hechasDe(lista),
      pct: lista.length ? (hechasDe(lista) / lista.length) * 100 : 0,
      acierto: puntuar(itemsParte).acierto,
    };
  }

  // Temas ordenados de peor a mejor acierto (solo los que tienen respuestas)
  const porTema = agrupar(items.filter((it) => it.eleccion != null), "tema")
    .sort((a, b) => a.acierto - b.acierto);

  return {
    total: preguntas.length,
    hechas,
    pct: preguntas.length ? (hechas / preguntas.length) * 100 : 0,
    acierto: puntuar(items).acierto,
    porParte,
    porTema,
    empezado: hechas > 0,
  };
}

/**
 * Resumen global para la pantalla de inicio.
 *   bloques: [{ id, titulo, preguntas: [...] }] ya cargados
 */
export function resumenGlobal(bloques, tests, hoy = new Date()) {
  const estado = estadoPreguntas(tests);
  const resumenes = bloques.map((b) => ({ bloque: b, ...resumenBloque(b.preguntas, tests) }));
  const empezados = resumenes.filter((r) => r.empezado);

  // Solo cuentan las preguntas que siguen existiendo en algún bloque
  const existentes = new Set(bloques.flatMap((b) => b.preguntas.map((p) => claveDe(p.bloque, p.id))));
  const items = todosLosItems(tests).filter((it) => existentes.has(claveDe(it.bloque, it.qid)));
  const total = puntuar(items);

  // Acierto de los últimos 7 días comparado con el de antes
  const haceUnaSemana = new Date(hoy);
  haceUnaSemana.setDate(haceUnaSemana.getDate() - 7);
  const limite = haceUnaSemana.toISOString();
  const semana = puntuar(items.filter((it) => it.fecha >= limite)).acierto;
  const antes = puntuar(items.filter((it) => it.fecha < limite)).acierto;

  const falladas = [...estado].filter(([k, e]) => e.ultima === "bad" && existentes.has(k)).map(([k]) => k);

  const ultimo = [...tests].sort((a, b) => b.fecha.localeCompare(a.fecha))[0];

  return {
    respondidas: empezados.reduce((s, r) => s + r.hechas, 0),
    totalEmpezados: empezados.reduce((s, r) => s + r.total, 0),
    acierto: total.acierto,
    variacionSemana: semana != null && antes != null ? semana - antes : null,
    neta: total.neta,
    racha: racha(tests, hoy),
    falladas,
    ultimoBloque: ultimo ? ultimo.bloques[0] : null,
    resumenes,
  };
}
