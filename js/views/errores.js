// =====================================================================
// views/errores.js — cuaderno de errores
// ---------------------------------------------------------------------
// Reúne en un sitio:
//   - las preguntas cuya ÚLTIMA respuesta fue un fallo (si luego la
//     aciertas, sale sola del cuaderno)
//   - las que guardaste a mano («Guardar en el cuaderno de errores»)
//   - las que tienen una nota tuya
// Los «fallos seguros» (fallaste marcando «Lo sé») van destacados: son
// ideas equivocadas, y corregirlas es lo que más rinde.
// =====================================================================
import { h, cabecera, rico } from "../ui.js";
import { cargarTodos } from "../data.js";
import { leerProgreso, marcar, guardarNota } from "../store.js";
import { indicePreguntas, cuadernoErrores } from "../estudio.js";
import { crearTest } from "../test-state.js";
import { salir } from "../auth.js";
import { PARTES } from "../config.js";

const MAX_TEST = 50;
const POR_PAGINA = 25;
const FILTROS = [
  ["todas", "Todas"],
  ["seguros", "Fallos seguros"],
  ["falladas", "Falladas"],
  ["marcadas", "Guardadas"],
  ["notas", "Con nota"],
];

let filtro = "todas";
let bloqueFiltro = "";

export async function pintar(raiz, { usuario, ir }) {
  raiz.replaceChildren(h("p", { class: "loading" }, "Abriendo tu cuaderno…"));
  const bloques = await cargarTodos();
  const porClave = indicePreguntas(bloques);
  const infoBloque = new Map(bloques.map((b) => [b.id, b]));
  const alSalir = () => { salir(); ir("/entrar"); };
  let mostrar = POR_PAGINA;
  const abiertas = new Set();
  let anotando = null;

  function dibujar() {
    const progreso = leerProgreso(usuario.id);
    const todas = cuadernoErrores(progreso, new Set(porClave.keys()));
    const deBloque = todas.filter((e) => !bloqueFiltro || e.bloque === bloqueFiltro);
    const cumple = {
      todas: () => true,
      seguros: (e) => e.errorSeguro,
      falladas: (e) => e.fallada,
      marcadas: (e) => e.marcada,
      notas: (e) => Boolean(e.nota),
    };
    const lista = deBloque.filter(cumple[filtro]);
    const falladasSemana = todas.filter((e) => e.fallada && Date.now() - Date.parse(e.fecha) < 7 * 86400000).length;

    const empezarTest = (entradas, titulo) => {
      crearTest({ titulo, modo: "practica", origen: "#/errores",
                  preguntas: entradas.slice(0, MAX_TEST).map((e) => ({ bloque: e.bloque, qid: e.qid })) });
      ir("/test");
    };

    const filtros = h("div", { class: "filters", role: "radiogroup", "aria-label": "Filtrar" },
      FILTROS.map(([id, texto]) => {
        const n = deBloque.filter(cumple[id]).length;
        return h("button", { type: "button", role: "radio", "aria-checked": String(filtro === id),
          class: `filter${filtro === id ? " is-on" : ""}${id === "seguros" ? " filter--pink" : ""}`,
          onclick: () => { filtro = id; mostrar = POR_PAGINA; dibujar(); } }, `${texto} ${n}`);
      }),
      bloques.length > 1 && h("select", { class: "filter-select", "aria-label": "Bloque", onchange: (ev) => { bloqueFiltro = ev.target.value; mostrar = POR_PAGINA; dibujar(); } },
        h("option", { value: "" }, "Todos los bloques"),
        bloques.map((b) => h("option", { value: b.id, selected: b.id === bloqueFiltro }, b.titulo))));

    const entrada = (e) => {
      const p = porClave.get(e.k);
      const b = infoBloque.get(e.bloque);
      const it = e.ultimo;
      const abierta = abiertas.has(e.k);
      const estado = e.errorSeguro ? ["Fallo seguro", "pink"] : e.fallada ? ["Fallada", "peach"] : e.marcada ? ["Guardada", "lilac"] : ["Con nota", "yellow"];
      const explicacion = Array.isArray(p.explicacion) ? p.explicacion : p.explicacion ? [p.explicacion] : [];

      let notaEl;
      if (anotando === e.k) {
        const area = h("textarea", { name: "nota", placeholder: "Por qué fallaste o cómo recordarla" }, e.nota);
        queueMicrotask(() => area.focus());
        notaEl = h("form", { class: "nb-noteform", onsubmit: (ev) => {
          ev.preventDefault(); guardarNota(usuario.id, e.k, area.value); anotando = null; dibujar();
        } }, area,
          h("div", { class: "report__actions" },
            h("button", { class: "btn btn--small", type: "submit" }, "Guardar nota"),
            h("button", { class: "btn btn--ghost btn--small", type: "button", onclick: () => { anotando = null; dibujar(); } }, "Cancelar")));
      } else if (e.nota) {
        notaEl = h("p", { class: "nb-note" }, h("b", {}, "Tu nota: "), e.nota);
      }

      return h("article", { class: "panel nb-entry" },
        h("div", { class: "nb-top" },
          h("span", { class: `chip chip--${estado[1]}` }, estado[0]),
          h("span", { class: "label" }, [b?.titulo, PARTES[p.parte]?.corto, p.tema].filter(Boolean).join(" · "))),
        h("p", { class: "nb-q" }, rico(p.enunciado)),
        it && it.eleccion !== it.correcta && it.eleccion != null && h("p", { class: "nb-bad" }, "Respondiste: ", rico(p.opciones[it.eleccion - 1] ?? "")),
        h("p", { class: "nb-ok" }, "Correcta: ", rico(p.opciones[p.correcta - 1])),
        abierta && h("div", { class: "nb-why" }, explicacion.map((t) => h("p", {}, rico(t)))),
        notaEl,
        h("div", { class: "nb-foot" },
          h("span", { class: "label" }, e.fallos ? (e.fallos === 1 ? "Fallada 1 vez" : `Fallada ${e.fallos} veces`) : "Sin fallos"),
          h("span", { class: "nb-actions" },
            h("button", { class: "link", type: "button", "aria-expanded": String(abierta),
              onclick: () => { abierta ? abiertas.delete(e.k) : abiertas.add(e.k); dibujar(); } }, abierta ? "Ocultar explicación" : "Explicación"),
            anotando !== e.k && h("button", { class: "link", type: "button", onclick: () => { anotando = e.k; dibujar(); } }, e.nota ? "Editar nota" : "Añadir nota"),
            e.marcada && h("button", { class: "link", type: "button", onclick: () => { marcar(usuario.id, e.k, false); dibujar(); } }, "Quitar"),
            h("button", { class: "link", type: "button", onclick: () => empezarTest([e], "Reintentar una pregunta") }, "Reintentar"))));
    };

    raiz.replaceChildren(
      cabecera(usuario, progreso.reportes.length, alSalir, "errores"),
      h("main", { class: "wrap nb-wrap" },
        h("div", { class: "res-head" },
          h("h1", {}, "Cuaderno de errores"),
          h("p", {}, todas.length
            ? `${todas.length} ${todas.length === 1 ? "pregunta" : "preguntas"}${falladasSemana ? ` · ${falladasSemana} falladas esta semana` : ""}. Cuando aciertes una fallada, sale sola del cuaderno.`
            : "Aquí irán las preguntas que falles, las que guardes y las que tengan una nota tuya.")),
        todas.length > 0 && filtros,
        lista.length > 0 && h("div", { class: "nb-cta" },
          h("button", { class: "btn", type: "button", onclick: () => empezarTest(lista, filtro === "seguros" ? "Repaso de fallos seguros" : "Test del cuaderno de errores") },
            lista.length > MAX_TEST ? `Test con ${MAX_TEST} de estas ${lista.length}` : `Test con ${lista.length === 1 ? "esta pregunta" : `estas ${lista.length}`}`)),
        lista.length
          ? h("section", { class: "nb-list" }, lista.slice(0, mostrar).map(entrada))
          : todas.length > 0 && h("div", { class: "panel empty" }, h("h3", {}, "Nada con este filtro"), h("p", {}, "Prueba con otro filtro u otro bloque.")),
        lista.length > mostrar && h("p", { style: "margin-top:16px;text-align:center" },
          h("button", { class: "btn btn--ghost", type: "button", onclick: () => { mostrar += POR_PAGINA; dibujar(); } }, `Ver ${Math.min(POR_PAGINA, lista.length - mostrar)} más`)),
        !todas.length && h("div", { class: "panel empty", style: "margin-top:24px" },
          h("h3", {}, "Tu cuaderno está vacío"),
          h("p", {}, "Haz un test: lo que falles aparecerá aquí con la respuesta correcta y un hueco para tu nota."),
          h("p", { style: "margin-top:18px" }, h("a", { class: "btn", href: "#/inicio" }, "Ir a tus bloques")))));
    window.emTema?.etiquetar();
  }

  dibujar();
}
