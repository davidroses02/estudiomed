// =====================================================================
// app.js — el "router": decide qué pantalla se ve
// ---------------------------------------------------------------------
// La web tiene una sola página (index.html). Lo que cambia es la parte
// de la URL después de "#", que el navegador NO envía al servidor:
//
//   #/entrar              → login
//   #/inicio              → métricas + lista de bloques
//   #/bloque/cardio-4     → un bloque, sus 3 partes y el configurador
//   #/test                → el test en curso
//   #/resultados/<id>     → resultado de un test terminado
//   #/reportes            → errores reportados en preguntas
//   #/tarjetas            → flashcards: repaso de hoy y tarjetas nuevas
//   #/tarjetas/onco       → flashcards nuevas de un bloque
//   #/errores             → cuaderno de errores (falladas, marcadas, notas)
//   #/dominio             → mapa de dominio por tema y estrategia MIR
//
// Cada vez que cambia el "#", el navegador lanza el evento "hashchange"
// y aquí pintamos la vista que corresponde.
//
// Usar "#" tiene una ventaja en GitHub Pages: como el servidor nunca ve
// esa parte, no hace falta configurar nada para que funcionen los
// enlaces directos ni el botón "atrás".
// =====================================================================
import { usuarioActual } from "./auth.js";
import { h } from "./ui.js";
import * as login from "./views/login.js";
import * as inicio from "./views/inicio.js";
import * as bloque from "./views/bloque.js";
import * as test from "./views/test.js";
import * as resultados from "./views/resultados.js";
import * as reportes from "./views/reportes.js";
import * as tarjetas from "./views/tarjetas.js";
import * as errores from "./views/errores.js";
import * as dominio from "./views/dominio.js";
import * as sync from "./sync.js";

// Patrón de URL → vista. ":id" captura un trozo de la URL.
const RUTAS = [
  ["/entrar", login, { publica: true }],
  ["/inicio", inicio],
  ["/bloque/:id", bloque],
  ["/test", test],
  ["/resultados/:id", resultados],
  ["/reportes", reportes],
  ["/tarjetas", tarjetas],
  ["/tarjetas/:id", tarjetas],
  ["/errores", errores],
  ["/dominio", dominio],
];

// Pantallas con una sesión a medias: no se repintan solas cuando llegan
// datos de otro dispositivo (se perdería lo que se está haciendo).
const NO_REPINTAR = ["/test", "/tarjetas"];

const raiz = document.getElementById("app");
let limpiarVistaAnterior = null;

/** Compara "/bloque/:id" con "/bloque/cardio-4" → { id: "cardio-4" } o null. */
function encaja(patron, ruta) {
  const a = patron.split("/"), b = ruta.split("/");
  if (a.length !== b.length) return null;
  const params = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(":")) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

export function ir(ruta) {
  if (location.hash === "#" + ruta) pintar();   // misma ruta: repintar
  else location.hash = ruta;                    // dispara hashchange → pintar
}

async function pintar() {
  const ruta = location.hash.slice(1) || "/inicio";
  const usuario = usuarioActual();

  // Sin sesión → al login. Con sesión, el login no tiene sentido → al inicio.
  if (!usuario && ruta !== "/entrar") return ir("/entrar");
  if (usuario && ruta === "/entrar") return ir("/inicio");

  let vista = null, params = null;
  for (const [patron, modulo] of RUTAS) {
    params = encaja(patron, ruta);
    if (params) { vista = modulo; break; }
  }
  if (!vista) return ir("/inicio");

  // Sincronización: se arranca una vez por usuario (y se para al salir)
  if (usuario && usuarioSync !== usuario.id) {
    pararSync();
    usuarioSync = usuario.id;
    pararSync = sync.arrancar(usuario.id, () => {
      const actual = location.hash.slice(1) || "/inicio";
      if (!NO_REPINTAR.some((r) => actual.startsWith(r))) pintar();
    });
  } else if (!usuario && usuarioSync) {
    pararSync();
    pararSync = () => {};
    usuarioSync = null;
  }

  // Las vistas con temporizadores devuelven una función para pararlos.
  if (typeof limpiarVistaAnterior === "function") limpiarVistaAnterior();
  limpiarVistaAnterior = null;

  try {
    limpiarVistaAnterior = await vista.pintar(raiz, { params, usuario, ir });
  } catch (error) {
    console.error(error);
    raiz.replaceChildren(h("main", { class: "wrap" },
      h("div", { class: "panel empty" },
        h("h3", {}, "No se ha podido cargar esta pantalla"),
        h("p", {}, "Comprueba la conexión y vuelve a intentarlo. Si sigue fallando, avisa a David con este mensaje: ",
          h("code", {}, error.message)),
        h("p", { style: "margin-top:18px" }, h("a", { class: "btn", href: "#/inicio" }, "Volver al inicio")))));
  }

  window.emTema?.etiquetar();
  pintarEstadoSync();
  // Al cambiar de pantalla, arriba del todo (como en una web normal)
  window.scrollTo(0, 0);
}

let usuarioSync = null;
let pararSync = () => {};

// El texto "Sincronizado" / "Sin conexión" de la cabecera
function pintarEstadoSync() {
  const texto = sync.textoEstado();
  for (const el of document.querySelectorAll(".sync-state")) {
    el.textContent = texto || "";
    el.dataset.estado = sync.estadoSync().estado;
    el.hidden = !texto;
  }
}
window.addEventListener("em:sync", pintarEstadoSync);

window.addEventListener("hashchange", pintar);
pintar();
