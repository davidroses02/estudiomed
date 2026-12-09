// =====================================================================
// store.js — dónde se guarda el progreso
// ---------------------------------------------------------------------
// Todo se guarda en localStorage del navegador, bajo una clave por
// usuario: "em:isa:progreso". Consecuencias (las de la opción A):
//   - El progreso del móvil y el del portátil son independientes.
//   - Si se borran los datos del navegador, se pierde.
//
// Forma de lo que guardamos (un único objeto JSON):
// {
//   version: 1,
//   tests: [                       ← cada test terminado
//     { id, bloques: ["cardio-4"], titulo, modo: "practica"|"simulacro",
//       fecha: "2026-12-09T21:14:00.000Z", duracion: 1260 (segundos),
//       items: [ { bloque, qid, parte, tema, eleccion: 1-4 | null, correcta: 1-4 } ] }
//   ],
//   reportes: [ { id, bloque, qid, nota, fecha } ]
// }
//
// Todas las métricas (acierto, racha, falladas…) se CALCULAN a partir
// de "tests" en metrics.js. Guardar solo los hechos, y calcular el
// resto, evita que dos datos se contradigan.
// =====================================================================

const VERSION = 1;
const vacio = () => ({ version: VERSION, tests: [], reportes: [] });
const clave = (usuario) => `em:${usuario}:progreso`;

export function leerProgreso(usuario) {
  try {
    const datos = JSON.parse(localStorage.getItem(clave(usuario)) || "null");
    if (!datos || datos.version !== VERSION) return vacio();
    // por si falta alguna lista en datos antiguos
    datos.tests ||= [];
    datos.reportes ||= [];
    return datos;
  } catch (e) {
    return vacio();
  }
}

function escribir(usuario, datos) {
  try {
    localStorage.setItem(clave(usuario), JSON.stringify(datos));
    return true;
  } catch (e) {
    // Lleno o bloqueado. Lo avisamos en la consola; la vista decide qué mostrar.
    console.error("No se pudo guardar el progreso", e);
    return false;
  }
}

/** Añade un test terminado. Devuelve true si se guardó. */
export function guardarTest(usuario, test) {
  const datos = leerProgreso(usuario);
  datos.tests.push(test);
  return escribir(usuario, datos);
}

export function guardarReporte(usuario, reporte) {
  const datos = leerProgreso(usuario);
  datos.reportes.push(reporte);
  return escribir(usuario, datos);
}

export function borrarReporte(usuario, id) {
  const datos = leerProgreso(usuario);
  datos.reportes = datos.reportes.filter((r) => r.id !== id);
  return escribir(usuario, datos);
}

/** Identificador corto y único (fecha + azar), p. ej. "lq2k3m-8f3a". */
export function nuevoId() {
  return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
}
