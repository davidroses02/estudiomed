// =====================================================================
// config.js — valores fijos de la aplicación
// ---------------------------------------------------------------------
// Si algún día quieres cambiar un texto o un número "de configuración",
// este es el único sitio que tienes que tocar.
// =====================================================================

// --- Acceso -----------------------------------------------------------
// OJO: esto NO es seguridad. La web es estática y pública: cualquiera
// que abra las DevTools puede leer este fichero. El login solo sirve
// para que nadie entre "por despiste". Por eso aquí no va nada secreto.
// Cada usuario guarda su propio progreso en su navegador (localStorage
// "em:<usuario>:progreso"), así que nadie pisa los resultados de otro.
// "avatar" es opcional: una imagen para el circulito de la cabecera. Si
// no hay, se muestra la inicial del nombre.
export const USUARIOS = {
  isa:   { clave: "isa",   nombre: "Isa",      avatar: "img/avatares/nutria.svg" },
  david: { clave: "david", nombre: "David" },
  lucia: { clave: "lucia", nombre: "Lucía" },
  lucip: { clave: "lucip", nombre: "Lucía P." },
  alba:  { clave: "alba",  nombre: "Alba" },
  natalia: { clave: "natalia", nombre: "Natalia" },
};

// --- Las partes que puede tener un bloque ---------------------------
// El nombre de la clave (apuntes, examenes, actualidad) es también el
// nombre del fichero JSON dentro de la carpeta del bloque.
const ANIO = new Date().getFullYear();
export const PARTES = {
  apuntes: {
    nombre: "Apuntes",
    corto: "Apuntes",       // para etiquetas pequeñas
    descripcion: "Preguntas hechas a partir de tus documentos del bloque.",
    color: "yellow",
  },
  examenes: {
    nombre: "Exámenes anteriores",
    corto: "Exámenes",
    descripcion: "Preguntas al estilo de los exámenes de otros años.",
    color: "blue",
  },
  actualidad: {
    // "Últimos 4 años": en 2026 → 2023–2026
    nombre: `Actualidad (${ANIO - 3}–${ANIO})`,
    corto: "Actualidad",
    descripcion: "Basadas en guías y evidencia recientes, con su fuente citada.",
    color: "green",
  },
  mir: {
    // Preguntas reales del examen MIR (últimas 4 convocatorias), con la
    // respuesta oficial del Ministerio de Sanidad.
    nombre: `Preguntas MIR (${ANIO - 3}–${ANIO})`,
    corto: "MIR",
    descripcion: "Preguntas reales del MIR con la respuesta oficial y su explicación.",
    color: "lilac",
  },
  ekg: {
    // Preguntas de electrocardiografía con su trazado (imagen SVG).
    nombre: "EKG (electrocardiograma)",
    corto: "EKG",
    descripcion: "Preguntas con trazado de ECG: ritmos, bloqueos, isquemia e iones.",
    color: "peach",
  },
};
export const ORDEN_PARTES = ["apuntes", "examenes", "mir", "ekg", "actualidad"];

// Colores que puede tener un bloque (deben existir en styles.css como
// --bar-<color> y --hl-<color>).
export const COLORES = ["pink", "blue", "green", "yellow", "lilac", "peach"];

// --- Test ---------------------------------------------------------------
export const TAMANOS_TEST = [10, 25, 50, "todas"];
export const TAMANO_POR_DEFECTO = 25;

// MIR: 210 preguntas en 4 h 30 min ≈ 77 s por pregunta. Redondeamos a 80.
export const SEGUNDOS_POR_PREGUNTA = 80;

// Umbrales para pintar los porcentajes de acierto de un color u otro.
export const UMBRAL_FLOJO = 60;   // < 60 %  → rosa
export const UMBRAL_BIEN = 75;    // ≥ 75 %  → verde (entre medias, amarillo)
