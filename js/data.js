// =====================================================================
// data.js — leer los bloques y sus preguntas
// ---------------------------------------------------------------------
// Estructura en disco (todo JSON estático, sin base de datos):
//
//   data/bloques/index.json           ← la lista de bloques
//   data/bloques/<id>/apuntes.json    ← preguntas de la parte 1
//   data/bloques/<id>/examenes.json   ← preguntas de la parte 2
//   data/bloques/<id>/actualidad.json ← preguntas de la parte 3
//
// El formato exacto está explicado en data/bloques/LEEME.md.
// =====================================================================
import { PARTES, COLORES } from "./config.js";

// Guardamos lo ya descargado para no pedirlo dos veces en la misma visita.
const cache = new Map();

async function json(ruta) {
  if (!cache.has(ruta)) {
    // "no-cache" = pregunta siempre al servidor si hay versión nueva
    // (así, cuando subas preguntas, se ven sin tener que forzar recarga).
    const promesa = fetch(ruta, { cache: "no-cache" }).then((r) => {
      if (!r.ok) throw new Error(`No se pudo cargar ${ruta} (${r.status})`);
      return r.json();
    });
    cache.set(ruta, promesa);
    // Si falla, lo quitamos de la caché para poder reintentar.
    promesa.catch(() => cache.delete(ruta));
  }
  return cache.get(ruta);
}

/** Lista de bloques (solo sus datos, sin preguntas). */
export async function cargarIndice() {
  const datos = await json("data/bloques/index.json");
  return (datos.bloques || []).map((b) => ({
    ...b,
    color: COLORES.includes(b.color) ? b.color : "lilac",
    partes: (b.partes || []).filter((p) => PARTES[p]),
  }));
}

/** Un bloque con todas sus preguntas. Devuelve null si no existe. */
export async function cargarBloque(id) {
  const indice = await cargarIndice();
  const bloque = indice.find((b) => b.id === id);
  if (!bloque) return null;

  // Pedimos las partes a la vez (Promise.all), no una detrás de otra.
  const listas = await Promise.all(
    bloque.partes.map(async (parte) => {
      let datos;
      try {
        datos = await json(`data/bloques/${id}/${parte}.json`);
      } catch (error) {
        // Parte apuntada en index.json pero sin fichero (o con JSON roto):
        // avisamos y seguimos con las demás, en vez de romper el bloque.
        console.warn(`No se pudo leer la parte "${parte}" del bloque ${id}:`, error.message);
        return [];
      }
      return (datos.preguntas || [])
        .map((p) => ({ ...p, parte, bloque: id, letras: Boolean(bloque.letras) }))
        .filter((p) => esValida(p, `${id}/${parte}`));
    })
  );
  // El id de cada pregunta debe ser único dentro del bloque: es lo que
  // usamos para recordar si la acertó o la falló.
  const vistos = new Set();
  const preguntas = listas.flat().filter((p) => {
    if (vistos.has(p.id)) { console.warn(`Pregunta con id repetido en ${id}: ${p.id}`); return false; }
    vistos.add(p.id);
    return true;
  });
  return { ...bloque, preguntas };
}

/** Todos los bloques con sus preguntas (para la pantalla de inicio). */
export async function cargarTodos() {
  const indice = await cargarIndice();
  const bloques = await Promise.all(indice.map((b) => cargarBloque(b.id)));
  return bloques.filter(Boolean);
}

// Comprueba que una pregunta tiene lo mínimo. Si no, la salta y avisa
// en la consola (F12) para que sepas qué pregunta está mal escrita.
function esValida(p, donde) {
  const problemas = [];
  if (!p.id) problemas.push("falta id");
  if (!p.enunciado) problemas.push("falta enunciado");
  if (!Array.isArray(p.opciones) || p.opciones.length < 2) problemas.push("opciones debe ser una lista");
  if (!Number.isInteger(p.correcta) || p.correcta < 1 || p.correcta > (p.opciones || []).length)
    problemas.push("correcta debe ser el número de la opción (empezando en 1)");
  if (problemas.length) console.warn(`Pregunta ignorada en ${donde} (${p.id || "sin id"}): ${problemas.join(", ")}`);
  return problemas.length === 0;
}
