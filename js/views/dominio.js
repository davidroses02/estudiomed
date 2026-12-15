// =====================================================================
// views/dominio.js — mapa de dominio por tema
// ---------------------------------------------------------------------
// Para cada tema de cada bloque: cuánto recordarías HOY (según el
// calendario de repaso, que tiene en cuenta tus aciertos y el tiempo
// que ha pasado) y cuántas de sus preguntas has visto. Pulsar un tema
// abre un test de ese tema. Debajo, tu estrategia MIR con todos tus
// tests: qué te aporta responder cuando dudas.
// =====================================================================
import { h, cabecera, pct } from "../ui.js";
import { cargarTodos } from "../data.js";
import { leerProgreso } from "../store.js";
import { estadosTarjetas } from "../fsrs.js";
import { dominioPorTema, temasMasOlvidados, preguntasDeTemas, estrategiaMIR, matrizSeguridad, itemsConSeguridad } from "../estudio.js";
import { crearTest } from "../test-state.js";
import { salir } from "../auth.js";

const NIVELES = {
  dominado: { nombre: "Dominado", color: "green" },
  camino: { nombre: "En camino", color: "yellow" },
  flojo: { nombre: "Flojo", color: "pink" },
  nuevo: { nombre: "Sin empezar", color: null },
};
const ORDEN = { flojo: 0, camino: 1, dominado: 2, nuevo: 3 };

export async function pintar(raiz, { usuario, ir }) {
  raiz.replaceChildren(h("p", { class: "loading" }, "Calculando tu mapa…"));
  const bloques = await cargarTodos();
  const progreso = leerProgreso(usuario.id);
  const ahora = Date.now();
  const estados = estadosTarjetas(progreso);
  const alSalir = () => { salir(); ir("/entrar"); };

  const practicar = (temas, titulo) => {
    const preguntas = preguntasDeTemas(bloques, estados, temas, ahora, 20);
    if (!preguntas.length) return;
    crearTest({ titulo, modo: "practica", origen: "#/dominio", preguntas });
    ir("/test");
  };

  const flojos = temasMasOlvidados(bloques, estados, ahora, 3);

  const panelBloque = (b) => {
    const temas = dominioPorTema(b.preguntas, estados, ahora)
      .sort((x, y) => ORDEN[x.nivel] - ORDEN[y.nivel] || (x.recuerdo ?? 0) - (y.recuerdo ?? 0) || x.tema.localeCompare(y.tema, "es"));
    const vistos = temas.filter((t) => t.recuerdo != null);
    const media = vistos.length ? vistos.reduce((s, t) => s + t.recuerdo * t.vistas, 0) / vistos.reduce((s, t) => s + t.vistas, 0) : null;
    return h("section", { class: "panel dm-block" },
      h("div", { class: "dm-head" },
        h("h2", {}, b.titulo),
        h("span", { class: "label" }, media == null ? "Sin empezar" : `Recuerdas de media el ${pct(media)}`)),
      h("div", { class: "dm-tiles" }, temas.map((t) => {
        const nivel = NIVELES[t.nivel];
        return h("button", { type: "button", class: `dm-tile dm-tile--${t.nivel}`,
          title: `Practicar ${t.tema}`, onclick: () => practicar([{ bloque: b.id, tema: t.tema }], `${b.titulo}: ${t.tema}`) },
          h("span", { class: "dm-name" }, t.tema),
          h("span", { class: "dm-meta" },
            t.recuerdo == null ? "Sin empezar" : `${pct(t.recuerdo)} · ${nivel.nombre.toLowerCase()}`),
          h("span", { class: "dm-cov" }, `${t.vistas} de ${t.total} vistas`));
      })));
  };

  // Estrategia MIR con toda la historia
  const items = itemsConSeguridad(progreso.tests);
  const filas = estrategiaMIR(items);
  const m = matrizSeguridad(items);
  const signo = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2).replace(".", ",");

  raiz.replaceChildren(
    cabecera(usuario, progreso.reportes.length, alSalir, "dominio"),
    h("main", { class: "wrap" },
      h("div", { class: "dm-top" },
        h("div", { class: "res-head" },
          h("h1", {}, "Mapa de dominio"),
          h("p", {}, "Cuánto recordarías hoy de cada tema, según tus aciertos y el tiempo desde tu último repaso. Pulsa un tema para practicarlo.")),
        h("ul", { class: "dm-legend", "aria-label": "Leyenda" },
          Object.entries(NIVELES).map(([id, n]) => h("li", {}, h("span", { class: `dm-dot dm-dot--${id}`, "aria-hidden": "true" }), n.nombre)))),
      flojos.length > 0 && h("div", { class: "review dm-cta" },
        h("div", {},
          h("b", {}, flojos.length === 1 ? "Tu tema más flojo" : `Tus ${flojos.length} temas más flojos`),
          h("div", { class: "label" }, flojos.map((t) => `${t.tema} (${pct(t.recuerdo)})`).join(" · "))),
        h("button", { class: "btn", type: "button",
          onclick: () => practicar(flojos.map((t) => ({ bloque: t.bloque, tema: t.tema })), "Temas más flojos") }, "Test de 20 preguntas de esos temas")),
      h("div", { class: "dm-grid" }, bloques.map(panelBloque)),

      h("section", { class: "panel dm-strategy" },
        h("h2", {}, "Tu estrategia MIR"),
        m.total === 0
          ? h("p", { class: "label" }, "Cuando marques «Lo sé», «Dudo» o «Ni idea» en los tests, aquí verás si te conviene responder cuando dudas.")
          : [
            h("p", { class: "label" }, `Con ${m.total} respuestas en las que marcaste tu seguridad. En el MIR un acierto suma 1 y un fallo resta 1/3.`),
            h("table", { class: "risk" },
              h("thead", {}, h("tr", {}, h("th", {}, "Seguridad"), h("th", {}, "Respondidas"), h("th", {}, "Acierto"), h("th", {}, "Puntos por pregunta"))),
              h("tbody", {}, filas.map((f) => h("tr", {},
                h("td", {}, f.nombre), h("td", {}, String(f.n)), h("td", {}, pct(f.acierto)),
                h("td", { class: f.puntos == null ? "" : f.puntos > 0 ? "is-pos" : f.puntos < 0 ? "is-neg" : "" }, f.puntos == null ? "—" : signo(f.puntos)))))),
            h("p", { class: "tip" }, m.errorSeguro
              ? `Tienes ${m.errorSeguro} ${m.errorSeguro === 1 ? "error seguro" : "errores seguros"} (fallos marcando «Lo sé»). Están en el cuaderno de errores: son lo que más rinde repasar.`
              : "No tienes errores seguros: cuando dices «Lo sé», aciertas."),
          ])));
}
