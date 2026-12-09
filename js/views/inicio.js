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

const MAX_REPASO = 25;

export async function pintar(raiz, { usuario, ir }) {
  raiz.replaceChildren(h("p", { class: "loading" }, "Cargando tus bloques…"));

  const bloques = await cargarTodos();
  const progreso = leerProgreso(usuario.id);
  const g = resumenGlobal(bloques, progreso.tests);

  const alSalir = () => { salir(); ir("/entrar"); };

  raiz.replaceChildren(
    cabecera(usuario, progreso.reportes.length, alSalir),
    h("main", { class: "wrap" },
      saludo(usuario, g, bloques),
      metricas(g),
      g.falladas.length > 0 && avisoFalladas(g.falladas, ir),
      h("div", { class: "section-h" },
        h("h2", {}, "Tus bloques"),
        h("span", { class: "label" }, bloques.length === 1 ? "1 bloque" : `${bloques.length} bloques`)),
      bloques.length
        ? h("section", { class: "blocks" }, g.resumenes.map(tarjetaBloque))
        : h("div", { class: "panel empty" },
            h("h3", {}, "Todavía no hay bloques"),
            h("p", {}, "Cuando David añada el primero (por ejemplo, Cardiología de 4.º) aparecerá aquí con sus preguntas.")),
      h("p", { class: "label", style: "margin-top:40px" },
        "Tu progreso se guarda en este navegador: el del móvil y el del ordenador van por separado.")));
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

function avisoFalladas(falladas, ir) {
  const n = falladas.length;
  const cuantas = Math.min(n, MAX_REPASO);
  const empezar = () => {
    const preguntas = barajar(falladas).slice(0, cuantas).map((k) => {
      const [bloque, ...resto] = k.split("/");
      return { bloque, qid: resto.join("/") };
    });
    crearTest({ titulo: "Repaso de falladas", modo: "practica", origen: "#/inicio", preguntas });
    ir("/test");
  };
  return h("div", { class: "review" },
    h("div", {},
      h("b", {}, n === 1 ? "Tienes 1 pregunta fallada por repasar" : `Tienes ${n} preguntas falladas por repasar`),
      h("div", { class: "label" }, n > MAX_REPASO
        ? `El repaso coge ${MAX_REPASO} al azar; las demás quedan para el siguiente.`
        : "Las que aciertes dejarán de aparecer aquí.")),
    h("button", { class: "btn", type: "button", onclick: empezar }, "Repasar falladas"));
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
