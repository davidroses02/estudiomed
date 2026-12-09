// =====================================================================
// seleccion.js — elegir qué preguntas entran en un test
// =====================================================================
import { claveDe } from "./metrics.js";
import { barajar } from "./ui.js";

/**
 *   preguntas:      todas las preguntas disponibles
 *   partes:         ["apuntes", "examenes"] → solo esas partes
 *   cuantas:        10, 25, 50 o "todas"
 *   soloPendientes: true → solo falladas o nunca respondidas
 *   estado:         Map de estadoPreguntas() (para saber cuáles están pendientes)
 * Devuelve [{ bloque, qid }] listo para crearTest().
 */
export function elegirPreguntas(preguntas, { partes, cuantas, soloPendientes, estado }) {
  let lista = preguntas.filter((p) => !partes || partes.includes(p.parte));
  if (soloPendientes) {
    lista = lista.filter((p) => estado.get(claveDe(p.bloque, p.id))?.ultima !== "ok");
  }
  lista = barajar(lista);
  if (cuantas !== "todas") lista = lista.slice(0, cuantas);
  return lista.map((p) => ({ bloque: p.bloque, qid: p.id }));
}
