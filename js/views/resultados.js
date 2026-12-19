// =====================================================================
// views/resultados.js — resultado de un test terminado
// =====================================================================
import { h, cabecera, pct, pct1, duracion, filaPorcentaje, rico, figuras, etiqueta } from "../ui.js";
import { cargarBloque } from "../data.js";
import { leerProgreso } from "../store.js";
import { puntuar, agrupar, todosLosItems, claveDe, diaLocal } from "../metrics.js";
import { salir } from "../auth.js";
import { crearTest } from "../test-state.js";
import { PARTES } from "../config.js";
import { matrizSeguridad, estrategiaMIR } from "../estudio.js";

export async function pintar(raiz, { params, usuario, ir }) {
  const progreso = leerProgreso(usuario.id);
  const test = progreso.tests.find((t) => t.id === params.id);
  const alSalir = () => { salir(); ir("/entrar"); };
  const top = cabecera(usuario, progreso.reportes.length, alSalir);

  if (!test) {
    raiz.replaceChildren(top, h("main", { class: "wrap" }, h("div", { class: "panel empty" },
      h("h3", {}, "No encuentro este test"),
      h("p", {}, "Los resultados se guardan en el navegador donde se hizo el test."),
      h("p", { style: "margin-top:18px" }, h("a", { class: "btn", href: "#/inicio" }, "Volver al inicio")))));
    return;
  }

  // Cargamos las preguntas para poder enseñar el enunciado y la explicación
  const bloques = (await Promise.all(test.bloques.map(cargarBloque))).filter(Boolean);
  const porClave = new Map();
  for (const b of bloques) for (const p of b.preguntas) porClave.set(claveDe(b.id, p.id), p);

  const r = puntuar(test.items);
  const anteriores = progreso.tests.filter((t) => t.id !== test.id && t.fecha < test.fecha);
  const media = puntuar(todosLosItems(anteriores)).acierto;

  const unBloque = test.bloques.length === 1 ? bloques[0] : null;
  const destino = unBloque ? `#/bloque/${encodeURIComponent(unBloque.id)}` : "#/inicio";

  // Falladas y en blanco, con su número de pregunta dentro del test
  const revisar = test.items.map((it, i) => ({ ...it, n: i + 1 })).filter((it) => it.eleccion !== it.correcta);
  const falladas = revisar.filter((it) => it.eleccion != null).length;
  const blancas = revisar.length - falladas;

  const repetir = () => {
    crearTest({ titulo: `Repetir falladas: ${test.titulo}`, modo: "practica", origen: destino,
                preguntas: revisar.map((it) => ({ bloque: it.bloque, qid: it.qid })) });
    ir("/test");
  };

  const stat = (titulo, valor, nota) =>
    h("div", { class: "stat" }, h("small", {}, titulo), h("b", {}, valor), h("small", {}, nota));

  const diferencia = media != null && r.acierto != null ? Math.round(r.acierto - media) : null;

  let tituloLista = "No has fallado ninguna";
  if (falladas) {
    tituloLista = falladas === 1 ? "La que has fallado" : `Las ${falladas} que has fallado`;
    if (blancas) tituloLista += ` y ${blancas} en blanco`;
  } else if (blancas) {
    tituloLista = blancas === 1 ? "La que dejaste en blanco" : `Las ${blancas} que dejaste en blanco`;
  }

  raiz.replaceChildren(top, h("main", { class: "wrap" },
    h("p", { class: "crumbs" },
      h("a", { href: destino }, unBloque ? unBloque.titulo : "Tus bloques"), " / ", h("b", {}, "Resultado")),
    h("div", { class: "res-head" },
      h("h1", {}, "Test terminado"),
      h("p", {}, [`${test.items.length} preguntas`, test.modo === "simulacro" ? "simulacro" : "práctica", cuando(test.fecha)].join(" · "))),

    h("section", { class: "panel stats score", "aria-label": "Puntuación" },
      stat("Correctas", `${r.ok} de ${r.n}`, `${pct(r.acierto)} de acierto`),
      stat("Nota neta tipo MIR", pct1(r.neta), `${r.ok} − ${r.bad} ÷ 3, sobre ${r.n}`),
      stat("Tiempo", duracion(test.duracion), `${duracion(test.duracion / r.n)} por pregunta`),
      stat("Respecto a tu media", diferencia == null ? "—" : `${diferencia > 0 ? "+" : diferencia < 0 ? "−" : ""}${Math.abs(diferencia)}`,
        diferencia == null ? "es tu primer test" : "puntos de acierto")),

    seguridad(test.items),

    h("div", { class: "split" },
      h("section", { class: "panel" },
        h("h2", {}, "Por partes"),
        agrupar(test.items, "parte").map((g) =>
          filaPorcentaje(`${PARTES[g.clave]?.corto || g.clave} (${g.n})`, g.acierto)),
        h("h2", {}, "Por temas"),
        agrupar(test.items, "tema").sort((a, b) => (a.acierto ?? -1) - (b.acierto ?? -1))
          .map((g) => filaPorcentaje(g.clave, g.acierto))),
      h("section", { class: "panel" },
        h("h2", {}, tituloLista),
        revisar.length === 0 && h("p", { class: "label" }, "Todas correctas. Buen trabajo."),
        revisar.map((it) => filaRevisar(it, porClave.get(claveDe(it.bloque, it.qid)))),
        h("div", { class: "res-actions" },
          revisar.length > 0 && h("button", { class: "btn", type: "button", onclick: repetir },
            revisar.length === 1 ? "Repetir la pregunta" : `Repetir las ${revisar.length}`),
          h("a", { class: "btn btn--ghost", href: destino }, unBloque ? "Volver al bloque" : "Volver al inicio"))))));
}

// «Lo que sabes de verdad» y «¿Te conviene arriesgar?». Solo aparece si
// en el test se marcó la seguridad de alguna respuesta.
function seguridad(items) {
  const m = matrizSeguridad(items);
  if (!m.total) return null;
  const casilla = (n, titulo, nota, color) =>
    h("div", { class: `cell cell--${color}` }, h("b", {}, String(n)), h("span", {}, titulo), h("small", {}, nota));
  const filas = estrategiaMIR(items);
  const signo = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(2).replace(".", ",");
  const lose = filas.find((f) => f.id === "se");
  const duda = filas.find((f) => f.id === "duda");

  let consejo = "Marca la seguridad en más preguntas para ver qué te conviene hacer cuando dudas.";
  if (duda.n >= 3) {
    consejo = duda.puntos > 0
      ? `Cuando dudas aciertas el ${Math.round(duda.acierto)} %: responder esas preguntas te suma puntos. No las dejes en blanco.`
      : `Cuando dudas aciertas solo el ${Math.round(duda.acierto)} %: en el MIR esas respuestas te restan. Repasa esos temas antes de arriesgar.`;
  }

  return h("div", { class: "split" },
    h("section", { class: "panel" },
      h("h2", {}, "Lo que sabes de verdad"),
      h("p", { class: "label" }, "Cruzando si acertaste con la seguridad que marcaste antes de responder."),
      h("div", { class: "matrix", role: "table", "aria-label": "Aciertos según tu seguridad" },
        h("span", {}), h("span", { class: "matrix__h" }, "Estabas segura"), h("span", { class: "matrix__h" }, "Dudabas o a ciegas"),
        h("span", { class: "matrix__r" }, "Acertaste"),
        casilla(m.dominado, "Dominado", "se espacian mucho", "green"),
        casilla(m.suerte, "Con suerte", "vuelven pronto como flashcard", "yellow"),
        h("span", { class: "matrix__r" }, "Fallaste"),
        casilla(m.errorSeguro, "Errores seguros", "lo más importante de repasar", "pink"),
        casilla(m.aprender, "Por aprender", "vuelven pronto como flashcard", "peach")),
      m.errorSeguro > 0 && h("p", { style: "margin-top:12px" },
        h("a", { class: "link", href: "#/errores" }, m.errorSeguro === 1 ? "Ver tu error seguro en el cuaderno" : `Ver tus ${m.errorSeguro} errores seguros en el cuaderno`))),
    h("section", { class: "panel" },
      h("h2", {}, "¿Te conviene arriesgar?"),
      h("p", { class: "label" }, "En el MIR un acierto suma 1 y un fallo resta 1/3. Esto es lo que te aportó cada tipo de respuesta."),
      h("table", { class: "risk" },
        h("thead", {}, h("tr", {}, h("th", {}, "Seguridad"), h("th", {}, "Respondidas"), h("th", {}, "Acierto"), h("th", {}, "Puntos por pregunta"))),
        h("tbody", {}, filas.map((f) => h("tr", {},
          h("td", {}, f.nombre), h("td", {}, String(f.n)), h("td", {}, pct(f.acierto)),
          h("td", { class: f.puntos == null ? "" : f.puntos > 0 ? "is-pos" : f.puntos < 0 ? "is-neg" : "" }, f.puntos == null ? "—" : signo(f.puntos)))))),
      h("p", { class: "tip" }, consejo),
      lose.n > 0 && h("p", { class: "label", style: "margin-top:10px" },
        `Cuando dices «Lo sé», aciertas el ${Math.round(lose.acierto)} %.`)));
}

// Una fila de la lista de falladas, con "Ver" para desplegar la explicación
function filaRevisar(it, p) {
  const resumen = p ? p.enunciado.replace(/\*/g, "") : "Pregunta que ya no existe";
  const corto = resumen.length > 110 ? resumen.slice(0, 107).trimEnd() + "…" : resumen;
  const que = it.eleccion == null ? `en blanco, era la ${etiqueta(p, it.correcta)}` : `elegiste la ${etiqueta(p, it.eleccion)}, era la ${etiqueta(p, it.correcta)}`;

  // h() se encarga de "aplanar" las listas de hijos (la explicación es una lista)
  const detalle = h("div", { class: "detail", hidden: true }, p && [
    h("p", {}, rico(p.enunciado)),
    figuras(p),
    h("p", {}, h("b", {}, `Correcta (${etiqueta(p, p.correcta)}): `), rico(p.opciones[p.correcta - 1])),
    it.eleccion != null && h("p", {}, h("b", {}, `Tu respuesta (${etiqueta(p, it.eleccion)}): `), rico(p.opciones[it.eleccion - 1] ?? "")),
    (Array.isArray(p.explicacion) ? p.explicacion : [p.explicacion]).filter(Boolean).map((t) => h("p", { class: "label" }, rico(t))),
  ]);
  const boton = h("button", { class: "link", type: "button", "aria-expanded": "false", disabled: !p, onclick: () => {
    detalle.hidden = !detalle.hidden;
    boton.textContent = detalle.hidden ? "Ver" : "Ocultar";
    boton.setAttribute("aria-expanded", String(!detalle.hidden));
  } }, "Ver");

  return h("div", { class: "failed" },
    h("span", { class: `n${it.eleccion == null ? " is-blank" : ""}` }, String(it.n)),
    h("div", {}, corto, h("span", { class: "t" }, [it.tema, que].filter(Boolean).join(" · "))),
    boton, detalle);
}

/** "hoy, 21:14" / "ayer, 09:05" / "3 dic, 18:30" */
function cuando(fechaIso) {
  const d = new Date(fechaIso);
  const hora = d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  const hoy = new Date();
  const ayer = new Date(); ayer.setDate(hoy.getDate() - 1);
  if (diaLocal(d) === diaLocal(hoy)) return `hoy, ${hora}`;
  if (diaLocal(d) === diaLocal(ayer)) return `ayer, ${hora}`;
  return `${d.toLocaleDateString("es-ES", { day: "numeric", month: "short" })}, ${hora}`;
}
