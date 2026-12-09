// =====================================================================
// test-state.js — el test que se está haciendo AHORA
// ---------------------------------------------------------------------
// Mientras Isa hace un test, su estado (qué preguntas, qué ha marcado,
// por cuál va) se guarda en sessionStorage. Así, si recarga la página o
// el móvil cierra la pestaña un momento, no pierde el test.
// sessionStorage se borra al cerrar la pestaña; el test TERMINADO pasa
// a localStorage (store.js) y ese sí se queda.
// =====================================================================
import { SEGUNDOS_POR_PREGUNTA } from "./config.js";
import { nuevoId } from "./store.js";

const CLAVE = "em-test-en-curso";

/**
 * Crea un test nuevo y lo deja guardado.
 *   preguntas: [{ bloque, qid }] ya elegidas y barajadas
 *   modo: "practica" (corrige al momento) | "simulacro" (con tiempo, corrige al final)
 *   origen: a dónde volver al terminar (p. ej. "#/bloque/cardio-4")
 */
export function crearTest({ titulo, modo, origen, preguntas }) {
  const estado = {
    id: nuevoId(),
    titulo,
    modo,
    origen,
    preguntas,
    respuestas: preguntas.map(() => null),   // 1-4 o null (en blanco)
    corregidas: preguntas.map(() => false),  // solo en práctica
    indice: 0,
    inicio: Date.now(),
    limite: modo === "simulacro" ? preguntas.length * SEGUNDOS_POR_PREGUNTA : null,
  };
  guardarEstado(estado);
  return estado;
}

export function leerTest() {
  try { return JSON.parse(sessionStorage.getItem(CLAVE) || "null"); }
  catch (e) { return null; }
}

export function guardarEstado(estado) {
  try { sessionStorage.setItem(CLAVE, JSON.stringify(estado)); } catch (e) {}
}

export function borrarTest() {
  try { sessionStorage.removeItem(CLAVE); } catch (e) {}
}
