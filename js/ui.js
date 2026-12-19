// =====================================================================
// ui.js — piezas comunes para construir las pantallas
// ---------------------------------------------------------------------
// Construimos el HTML con la función h() en vez de con innerHTML.
// Motivo (te sonará del SOC): con innerHTML, un texto que contenga
// "<img onerror=...>" se ejecutaría (XSS). h() siempre mete el texto
// como texto, nunca como HTML.
//
// Ejemplo:
//   h("p", { class: "label" }, "Hola ", h("b", {}, nombre))
//   → <p class="label">Hola <b>Isa</b></p>
// =====================================================================
import { UMBRAL_FLOJO, UMBRAL_BIEN } from "./config.js";
import { textoEstado, estadoSync } from "./sync.js";

export function h(etiqueta, props = {}, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in el && typeof v !== "string") el[k] = v;   // propiedades como checked, disabled, value
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const hijo of hijos.flat(Infinity)) {
    if (hijo == null || hijo === false) continue;
    el.append(hijo instanceof Node ? hijo : String(hijo));
  }
  return el;
}

/**
 * Texto con un mini-formato seguro:
 *   **negrita**  y  *cursiva*
 * Devuelve una lista de nodos para meter con h(). Útil en enunciados
 * ("**¿Cuál es el diagnóstico más probable?**") y explicaciones.
 */
export function rico(texto) {
  const nodos = [];
  const partes = String(texto ?? "").split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  for (const p of partes) {
    if (!p) continue;
    if (p.startsWith("**") && p.endsWith("**")) nodos.push(h("strong", {}, p.slice(2, -2)));
    else if (p.startsWith("*") && p.endsWith("*") && p.length > 2) nodos.push(h("i", {}, p.slice(1, -1)));
    else nodos.push(p);
  }
  return nodos;
}

/**
 * Imágenes de una pregunta (por ejemplo, un ECG). En el JSON:
 *   "imagenes": [{ "src": "data/bloques/cardio-4/ecg/fa.svg", "alt": "…", "pie": "…" }]
 * Por seguridad solo se aceptan rutas relativas dentro de data/ con
 * extensión de imagen (nada de "javascript:" ni de webs externas).
 */
const RUTA_IMAGEN = /^data\/[\w\-\/]+\.(svg|png|jpe?g|webp)$/i;
export function figuras(p) {
  const lista = Array.isArray(p?.imagenes) ? p.imagenes : [];
  return lista.filter((im) => im && RUTA_IMAGEN.test(im.src || "")).map((im) =>
    h("figure", { class: "fig" },
      h("div", { class: "fig__scroll" },
        h("a", { href: im.src, target: "_blank", rel: "noopener", title: "Abrir la imagen a tamaño completo" },
          h("img", { src: im.src, alt: im.alt || "Imagen de la pregunta", loading: "lazy", decoding: "async" }))),
      h("figcaption", {}, im.pie ? [im.pie, " · "] : null, h("a", { href: im.src, target: "_blank", rel: "noopener" }, "Abrir a tamaño completo"))));
}

/** 71.43 → "71 %"; null → "—" */
// (el signo menos tipográfico "−" se lee mejor que el guion "-")
export const pct = (v) => (v == null ? "—" : `${Math.round(v)} %`.replace("-", "−"));
/** 62.666 → "62,7 %" (un decimal, con coma) */
export const pct1 = (v) => (v == null ? "—" : `${v.toFixed(1).replace(".", ",")} %`.replace("-", "−"));

/** 1260 → "21 min"; 75 → "1 min 15 s"; 3720 → "1 h 2 min" */
export function duracion(seg) {
  seg = Math.round(seg);
  if (seg < 60) return `${seg} s`;
  const h_ = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = seg % 60;
  if (h_) return `${h_} h ${m} min`;
  return s && m < 10 ? `${m} min ${s} s` : `${m} min`;
}

/** Cronómetro: 760 → "12:40"; 3725 → "1:02:05" */
export function reloj(seg) {
  seg = Math.max(0, Math.floor(seg));
  const dos = (n) => String(n).padStart(2, "0");
  const h_ = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = seg % 60;
  return h_ ? `${h_}:${dos(m)}:${dos(s)}` : `${dos(m)}:${dos(s)}`;
}

/** Color según el % de acierto: flojo (rosa), regular (amarillo), bien (verde). */
export function colorAcierto(v) {
  if (v == null) return "lilac";
  if (v < UMBRAL_FLOJO) return "pink";
  if (v < UMBRAL_BIEN) return "yellow";
  return "green";
}

/** Barra de progreso con forma de subrayador. */
export function barra(porcentaje, color, etiqueta) {
  const ancho = Math.max(0, Math.min(100, porcentaje || 0));
  return h("div", { class: "stroke", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100",
                     "aria-valuenow": String(Math.round(ancho)), "aria-label": etiqueta || null },
    h("span", { style: `width:${ancho}%;background:var(--bar-${color})` }));
}

/** Fila "Tema ▬▬▬▬ 48 %" usada en bloque y resultados. */
export function filaPorcentaje(nombre, valor, color = colorAcierto(valor)) {
  return h("div", { class: "weak-row" },
    h("span", {}, nombre), barra(valor, color, nombre), h("em", {}, pct(valor)));
}

/** Botón de modo claro/oscuro (el clic lo gestiona theme.js). */
export function botonTema() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = (clase, dibujo) => {
    const s = document.createElementNS(ns, "svg");
    s.setAttribute("class", clase); s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "2"); s.setAttribute("stroke-linecap", "round");
    s.setAttribute("stroke-linejoin", "round"); s.setAttribute("aria-hidden", "true");
    for (const [tag, attrs] of dibujo) {
      const e = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      s.append(e);
    }
    return s;
  };
  return h("button", { class: "theme-btn", type: "button", "aria-label": "Cambiar de tema" },
    svg("i-moon", [["path", { d: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" }]]),
    svg("i-sun", [["circle", { cx: "12", cy: "12", r: "4" }],
                  ["path", { d: "M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" }]]));
}

/**
 * Barra superior de las pantallas "normales", con las pestañas de
 * navegación debajo.
 *   numReportes: si > 0, aparece el enlace a Reportes
 *   activa:      "inicio" | "repaso" | "errores" | "dominio" (pestaña resaltada)
 */
export function cabecera(usuario, numReportes, alSalir, activa = null) {
  // [id, enlace, texto, texto corto para el móvil]
  const pestanas = [
    ["inicio", "#/inicio", "Inicio", "Inicio"],
    ["repaso", "#/tarjetas", "Flashcards", "Flashcards"],
    ["errores", "#/errores", "Cuaderno de errores", "Errores"],
    ["dominio", "#/dominio", "Mapa de dominio", "Dominio"],
  ];
  return h("header", { class: "top" },
    h("div", { class: "top__in" },
      h("a", { class: "mark", href: "#/inicio" }, "Estudio", h("i", {}, "Med")),
      h("nav", { class: "user", "aria-label": "Cuenta" },
        h("span", { class: "sync-state", role: "status", "data-estado": estadoSync().estado, hidden: !textoEstado() }, textoEstado() || ""),
        botonTema(),
        numReportes > 0 && h("a", { class: "link", href: "#/reportes" }, `Reportes (${numReportes})`),
        h("span", { class: "name" }, usuario.nombre),
        avatar(usuario),
        h("button", { class: "link", type: "button", onclick: alSalir }, "Salir"))),
    h("nav", { class: "tabs", "aria-label": "Secciones" },
      h("div", { class: "tabs__in" },
        pestanas.map(([id, href, texto, corto]) =>
          h("a", { href, class: id === activa ? "is-active" : null, "aria-current": id === activa ? "page" : null, "aria-label": texto },
            h("span", { class: "t-long" }, texto), h("span", { class: "t-short" }, corto))))));
}

/** Circulito de la cabecera: la imagen del usuario si tiene, si no su inicial. */
function avatar(usuario) {
  const ruta = usuario.avatar;
  if (ruta && /^img\/[\w\-\/]+\.(svg|png|jpe?g|webp)$/.test(ruta)) {
    return h("span", { class: "avatar avatar--img", "aria-hidden": "true" },
      h("img", { src: ruta, alt: "", width: "34", height: "34" }));
  }
  return h("span", { class: "avatar", "aria-hidden": "true" }, usuario.nombre[0]);
}

/** Mezcla una lista (algoritmo de Fisher–Yates). No modifica la original. */
export function barajar(lista) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** "cardiología" → "Cardiología" */
export const capital = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/**
 * Cómo se llama la opción n (1, 2, 3…) de una pregunta: «A», «B»… en los
 * bloques con "letras": true en index.json (exámenes con opciones a-e),
 * y «1», «2»… en el resto.
 */
export function etiqueta(p, n) {
  return p && p.letras ? "ABCDEFGH"[n - 1] || String(n) : String(n);
}
