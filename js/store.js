// =====================================================================
// store.js — dónde se guarda el progreso
// ---------------------------------------------------------------------
// Todo se guarda en localStorage del navegador, bajo una clave por
// usuario: "em:isa:progreso". Si la sincronización está activada
// (sync.js + Supabase), se copia también a la nube y se junta con lo
// de los demás dispositivos de ese usuario.
//
// Forma de lo que guardamos (un único objeto JSON):
// {
//   version: 1,
//   tests: [                       ← cada test terminado
//     { id, bloques: ["cardio-4"], titulo, modo: "practica"|"simulacro",
//       fecha: "2026-12-09T21:14:00.000Z", duracion: 1260 (segundos),
//       items: [ { bloque, qid, parte, tema, eleccion: 1-4 | null, correcta: 1-4,
//                  seguridad: "se" | "duda" | "nidea" (opcional) } ] }
//   ],
//   repasos: [ { id, k: "bloque/qid", f: fecha, g: 1-4 } ]   ← notas de flashcards
//   marcadas: { "bloque/qid": { on: true|false, f: fecha } }
//   notas:    { "bloque/qid": { texto: "…", f: fecha } }      ← texto "" = borrada
//   reportes: [ { id, bloque, qid, nota, fecha } ],
//   borrados: { "<id de reporte>": fecha }                    ← para que no "resuciten" al sincronizar
//   ajustes:  { nuevasPorDia, objetivoDiario, preguntarSeguridad, f }
// }
//
// Todas las métricas (acierto, racha, calendario de repaso…) se
// CALCULAN a partir de estos hechos. Guardar solo hechos, y calcular el
// resto, evita que dos datos se contradigan y hace que juntar dos
// dispositivos sea fácil (merge.js).
// =====================================================================

export const VERSION = 1;
export const AJUSTES_POR_DEFECTO = { nuevasPorDia: 15, objetivoDiario: 40, preguntarSeguridad: true, f: "" };

const clave = (usuario) => `em:${usuario}:progreso`;

/** Rellena lo que falte (datos antiguos o recién bajados de la nube). */
export function normalizar(datos) {
  const d = datos && typeof datos === "object" && datos.version === VERSION ? datos : {};
  return {
    version: VERSION,
    tests: Array.isArray(d.tests) ? d.tests : [],
    repasos: Array.isArray(d.repasos) ? d.repasos : [],
    marcadas: d.marcadas && typeof d.marcadas === "object" ? d.marcadas : {},
    notas: d.notas && typeof d.notas === "object" ? d.notas : {},
    reportes: Array.isArray(d.reportes) ? d.reportes : [],
    borrados: d.borrados && typeof d.borrados === "object" ? d.borrados : {},
    ajustes: { ...AJUSTES_POR_DEFECTO, ...(d.ajustes || {}) },
  };
}

export function leerProgreso(usuario) {
  try {
    return normalizar(JSON.parse(localStorage.getItem(clave(usuario)) || "null"));
  } catch (e) {
    return normalizar(null);
  }
}

/**
 * Guarda el progreso entero. Si "avisar" es true, lanza el evento
 * "em:guardado" para que sync.js lo suba a la nube.
 */
export function escribirProgreso(usuario, datos, avisar = true) {
  try {
    localStorage.setItem(clave(usuario), JSON.stringify(datos));
  } catch (e) {
    // Lleno o bloqueado. Lo avisamos en la consola; la vista decide qué mostrar.
    console.error("No se pudo guardar el progreso", e);
    return false;
  }
  if (avisar && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("em:guardado", { detail: { usuario } }));
  }
  return true;
}

/** Lee, cambia con "cambiar(datos)" y guarda. Devuelve true si se guardó. */
function actualizar(usuario, cambiar) {
  const datos = leerProgreso(usuario);
  cambiar(datos);
  return escribirProgreso(usuario, datos);
}

const ahora = () => new Date().toISOString();

/** Añade un test terminado. Devuelve true si se guardó. */
export function guardarTest(usuario, test) {
  return actualizar(usuario, (d) => d.tests.push(test));
}

/** Nota de una flashcard (1 Otra vez · 2 Difícil · 3 Bien · 4 Fácil). */
export function guardarRepaso(usuario, k, g) {
  return actualizar(usuario, (d) => d.repasos.push({ id: nuevoId(), k, f: ahora(), g }));
}

export function marcar(usuario, k, on) {
  return actualizar(usuario, (d) => { d.marcadas[k] = { on: Boolean(on), f: ahora() }; });
}

export function guardarNota(usuario, k, texto) {
  return actualizar(usuario, (d) => { d.notas[k] = { texto: String(texto || "").trim().slice(0, 1000), f: ahora() }; });
}

export function guardarAjustes(usuario, cambios) {
  return actualizar(usuario, (d) => { d.ajustes = { ...d.ajustes, ...cambios, f: ahora() }; });
}

export function guardarReporte(usuario, reporte) {
  return actualizar(usuario, (d) => d.reportes.push(reporte));
}

export function borrarReporte(usuario, id) {
  return actualizar(usuario, (d) => {
    d.reportes = d.reportes.filter((r) => r.id !== id);
    d.borrados[id] = ahora();
  });
}

/** Claves "bloque/qid" marcadas ahora mismo. */
export const marcadasActivas = (progreso) =>
  new Set(Object.entries(progreso.marcadas).filter(([, v]) => v.on).map(([k]) => k));

/** Nota de una pregunta ("" si no tiene). */
export const notaDe = (progreso, k) => progreso.notas[k]?.texto || "";

/** Identificador corto y único (fecha + azar), p. ej. "lq2k3m-8f3a". */
export function nuevoId() {
  return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
}
