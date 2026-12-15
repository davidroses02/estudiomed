// =====================================================================
// views/inicio.js — saludo, métricas globales y lista de bloques
// =====================================================================
import { h, cabecera, barra, pct, barajar } from "../ui.js";
import { cargarTodos } from "../data.js";
import { leerProgreso } from "../store.js";
import { resumenGlobal } from "../metrics.js";
import { salir } from "../auth.js";
import { crearTest } from "../test-state.js";
import { PARTES, ORDEN_PARTES } from "../config.js";
import { estadosTarjetas, prevision } from "../fsrs.js";
import { indicePreguntas, pendientesHoy, nuevasEmpezadasHoy, sinVer, actividadHoy, temasMasOlvidados, testMixto } from "../estudio.js";
import { claveDe } from "../metrics.js";
import { activada as syncActivada } from "../sync.js";

const MAX_REPASO = 25;

export async function pintar(raiz, { usuario, ir }) {
  raiz.replaceChildren(h("p", { class: "loading" }, "Cargando tus bloques…"));

  const bloques = await cargarTodos();
  const progreso = leerProgreso(usuario.id);
  const g = resumenGlobal(bloques, progreso.tests);
  const ahora = Date.now();
  const estados = estadosTarjetas(progreso);

  const alSalir = () => { salir(); ir("/entrar"); };

  raiz.replaceChildren(
    cabecera(usuario, progreso.reportes.length, alSalir, "inicio"),
    h("main", { class: "wrap" },
      saludo(usuario, g, bloques),
      metricas(g),
      repasoDeHoy({ bloques, progreso, estados, ahora, g, ir }),
      h("div", { class: "section-h" },
        h("h2", {}, "Tus bloques"),
        h("span", { class: "label" }, bloques.length === 1 ? "1 bloque" : `${bloques.length} bloques`)),
      bloques.length
        ? h("section", { class: "blocks" }, g.resumenes.map(tarjetaBloque))
        : h("div", { class: "panel empty" },
            h("h3", {}, "Todavía no hay bloques"),
            h("p", {}, "Cuando David añada el primero (por ejemplo, Cardiología de 4.º) aparecerá aquí con sus preguntas.")),
      h("p", { class: "label", style: "margin-top:40px" }, syncActivada()
        ? "Tu progreso se guarda en este navegador y se sincroniza con tus otros dispositivos."
        : "Tu progreso se guarda en este navegador: el del móvil y el del ordenador van por separado.")));
}

function saludo(usuario, g, bloques) {
  const frases = [];
  const r = g.racha.actual;
  if (r > 1) frases.push(`Llevas ${r} días seguidos estudiando.`);
  else if (r === 1) frases.push("Has empezado una racha de estudio.");
  const ultimo = bloques.find((b) => b.id === g.ultimoBloque);
  if (ultimo) frases.push(`La última vez estuviste en ${ultimo.titulo}.`);
  if (!frases.length) frases.push(bloques.length ? "Elige un bloque para empezar." : "Aquí verás tu progreso en cuanto haya bloques.");
  return h("div", { class: "hello" }, h("h1", {}, `Hola, ${usuario.nombre}`), h("p", {}, frases.join(" ")));
}

function metricas(g) {
  const stat = (titulo, valor, nota) =>
    h("div", { class: "stat" }, h("small", {}, titulo), h("b", {}, valor), h("small", {}, nota));

  let notaAcierto = "sobre todas tus respuestas";
  if (g.variacionSemana != null) {
    const v = Math.round(g.variacionSemana);
    notaAcierto = v === 0 ? "igual que la semana pasada" : `${v > 0 ? "+" : "−"}${Math.abs(v)} puntos esta semana`;
  }
  const dias = (n) => (n === 1 ? "1 día" : `${n} días`);

  return h("section", { class: "panel stats", "aria-label": "Tus métricas" },
    stat("Preguntas respondidas", String(g.respondidas),
      g.totalEmpezados ? `de ${g.totalEmpezados} en tus bloques empezados` : "aún no has empezado ningún bloque"),
    stat("Acierto", pct(g.acierto), notaAcierto),
    stat("Nota neta tipo MIR", pct(g.neta), "aciertos − errores ÷ 3"),
    stat("Racha", dias(g.racha.actual), `récord: ${dias(g.racha.record)}`));
}

// ---------------------------------------------------------------------
// «Repaso de hoy»: flashcards pendientes, falladas y test mixto, con la
// previsión de los próximos días y los temas que más se te olvidan.
// ---------------------------------------------------------------------
function repasoDeHoy({ bloques, progreso, estados, ahora, g, ir }) {
  const porClave = indicePreguntas(bloques);
  const existentes = new Set(porClave.keys());
  const pendientes = pendientesHoy(estados, existentes, ahora).length;
  const empezados = bloques.filter((b) => b.preguntas.some((p) => estados.has(claveDe(b.id, p.id))));
  const disponibles = sinVer((empezados.length ? empezados : bloques).flatMap((b) => b.preguntas), estados).length;
  const nuevas = Math.min(disponibles, Math.max(0, progreso.ajustes.nuevasPorDia - nuevasEmpezadasHoy(progreso, ahora)));
  const hechasHoy = actividadHoy(progreso, ahora);
  const objetivo = progreso.ajustes.objetivoDiario;
  const tarjetas = pendientes + nuevas;
  const vacio = estados.size === 0;

  const mixto = () => {
    const preguntas = testMixto(bloques, estados, ahora, 20);
    if (!preguntas.length) return;
    crearTest({ titulo: "Test mixto", modo: "practica", origen: "#/inicio", preguntas });
    ir("/test");
  };

  const tile = (color, titulo, numero, unidad, texto, accion) =>
    h("div", { class: "today__tile" },
      h("span", { class: `chip chip--${color}` }, titulo),
      h("p", { class: "today__num" }, h("b", {}, String(numero)), " ", unidad),
      h("p", { class: "label" }, texto),
      accion);

  return h("section", { class: "panel today", "aria-label": "Repaso de hoy" },
    h("div", { class: "today__head" },
      h("h2", {}, "Repaso de hoy"),
      h("div", { class: "today__chips" },
        h("span", { class: `chip ${hechasHoy >= objetivo ? "chip--green" : "chip--yellow"}` },
          hechasHoy >= objetivo ? `Objetivo cumplido: ${hechasHoy}` : `Hoy: ${hechasHoy} de ${objetivo}`))),
    h("div", { class: "today__tiles" },
      tile("green", "Flashcards", tarjetas, tarjetas === 1 ? "tarjeta" : "tarjetas",
        vacio ? "Aprende preguntas como tarjetas: el calendario decide cuándo vuelven."
          : `${pendientes} para repasar${nuevas ? ` y ${nuevas} nuevas` : ""}.`,
        h("a", { class: tarjetas ? "btn btn--small" : "btn btn--ghost btn--small", href: "#/tarjetas" }, tarjetas ? "Empezar flashcards" : "Ver flashcards")),
      tile("pink", "Falladas", g.falladas.length, g.falladas.length === 1 ? "pregunta" : "preguntas",
        g.falladas.length ? "Las que aciertes dejarán de aparecer." : "No tienes preguntas falladas pendientes.",
        g.falladas.length > 0 && h("button", { class: "btn btn--ghost btn--small", type: "button", onclick: () => repasarFalladas(g.falladas, ir) }, "Repasar falladas")),
      tile("lilac", "Test mixto", 20, "preguntas",
        "Mezcla temas y bloques, sobre todo de lo que se te está olvidando.",
        h("button", { class: "btn btn--ghost btn--small", type: "button", disabled: !bloques.length, onclick: mixto }, "Empezar test mixto"))),
    !vacio && h("div", { class: "today__more" },
      grafico7dias(prevision(estados, ahora, 7), ahora),
      olvidos(temasMasOlvidados(bloques, estados, ahora, 3))));
}

/** Barras: cuántas tarjetas vencen cada uno de los próximos 7 días. */
function grafico7dias(cuenta, ahora) {
  const max = Math.max(1, ...cuenta);
  const nombreDia = (i) => {
    if (i === 0) return "Hoy";
    if (i === 1) return "Mañana";
    return new Date(ahora + i * 86400000).toLocaleDateString("es-ES", { weekday: "short" }).replace(".", "");
  };
  const total = cuenta.reduce((a, b) => a + b, 0);
  return h("figure", { class: "week" },
    h("figcaption", {}, h("b", {}, "Próximos 7 días"), h("span", { class: "label" }, `${total} tarjetas`)),
    h("div", { class: "week__bars", role: "img",
               "aria-label": cuenta.map((n, i) => `${nombreDia(i)}: ${n}`).join(", ") },
      cuenta.map((n, i) => h("div", { class: "week__col", title: `${nombreDia(i)}: ${n} ${n === 1 ? "tarjeta" : "tarjetas"}` },
        h("span", { class: "week__val" }, String(n)),
        h("span", { class: `week__bar${i === 0 ? " is-today" : ""}`, style: `height:${n ? Math.max(4, (n / max) * 100) : 0}%` }),
        h("span", { class: "week__day" }, nombreDia(i))))));
}

function olvidos(temas) {
  return h("div", { class: "forget" },
    h("b", {}, "Lo que más se te olvida"),
    temas.length
      ? h("ul", {}, temas.map((t) => h("li", {},
          h("span", {}, t.tema), h("em", { class: t.recuerdo < 65 ? "is-low" : "" }, `${pct(t.recuerdo)} recordado`))))
      : h("p", { class: "label" }, "Aún no hay datos suficientes."),
    h("a", { class: "link", href: "#/dominio" }, "Ver el mapa de dominio"));
}

function repasarFalladas(falladas, ir) {
  const cuantas = Math.min(falladas.length, MAX_REPASO);
  const preguntas = barajar(falladas).slice(0, cuantas).map((k) => {
    const [bloque, ...resto] = k.split("/");
    return { bloque, qid: resto.join("/") };
  });
  crearTest({ titulo: "Repaso de falladas", modo: "practica", origen: "#/inicio", preguntas });
  ir("/test");
}

function tarjetaBloque(r) {
  const b = r.bloque;
  const porParte = (parte) => r.porParte[parte]?.total || 0;
  const pctHecho = Math.round(r.pct);
  const [texto, clase] = pctHecho === 0 ? ["Empezar", "btn btn--ghost"]
    : pctHecho >= 100 ? ["Repasar", "btn btn--ghost"]
    : ["Continuar", "btn"];

  return h("article", { class: "panel block" },
    h("span", { class: "tab", style: `background:var(--bar-${b.color})`, "aria-hidden": "true" }),
    h("h3", {}, b.titulo),
    h("p", { class: "course" }, [b.curso && `${b.curso} curso`, `${r.total} preguntas`].filter(Boolean).join(" · ")),
    h("div", { class: "parts" },
      ORDEN_PARTES.filter((p) => porParte(p) > 0)
        .map((p) => h("span", { class: "chip" }, `${PARTES[p].corto} ${porParte(p)}`))),
    h("div", { class: "prog" },
      h("div", { class: "prog-row" }, h("span", {}, "Hecho"), h("b", {}, `${pctHecho} %`)),
      barra(r.pct, b.color, `Progreso de ${b.titulo}`)),
    h("div", { class: "foot" },
      h("span", { class: "label" }, r.total === 0 ? "Sin preguntas todavía" : r.empezado ? `Acierto ${pct(r.acierto)}` : "Sin empezar"),
      h("a", { class: clase, href: `#/bloque/${encodeURIComponent(b.id)}` }, texto)));
}
