// =====================================================================
// views/bloque.js — un bloque: sus 3 partes, temas flojos y "Hacer un test"
// =====================================================================
import { h, cabecera, barra, pct, filaPorcentaje } from "../ui.js";
import { cargarBloque } from "../data.js";
import { leerProgreso } from "../store.js";
import { resumenBloque, estadoPreguntas } from "../metrics.js";
import { salir } from "../auth.js";
import { crearTest } from "../test-state.js";
import { elegirPreguntas } from "../seleccion.js";
import { PARTES, ORDEN_PARTES, TAMANOS_TEST, TAMANO_POR_DEFECTO } from "../config.js";

export async function pintar(raiz, { params, usuario, ir }) {
  raiz.replaceChildren(h("p", { class: "loading" }, "Cargando el bloque…"));

  const bloque = await cargarBloque(params.id);
  const progreso = leerProgreso(usuario.id);
  const alSalir = () => { salir(); ir("/entrar"); };
  const top = cabecera(usuario, progreso.reportes.length, alSalir);

  if (!bloque) {
    raiz.replaceChildren(top, h("main", { class: "wrap" },
      h("div", { class: "panel empty" },
        h("h3", {}, "Este bloque no existe"),
        h("p", {}, "Puede que el enlace sea antiguo o que el bloque se haya renombrado."),
        h("p", { style: "margin-top:18px" }, h("a", { class: "btn", href: "#/inicio" }, "Volver a tus bloques")))));
    return;
  }

  const r = resumenBloque(bloque.preguntas, progreso.tests);
  const estado = estadoPreguntas(progreso.tests);
  // Solo las partes que tienen alguna pregunta (las demás no se muestran)
  const partes = ORDEN_PARTES.filter((p) => r.porParte[p]?.total > 0);

  // Empieza un test y salta a la pantalla de preguntas
  const empezar = (titulo, modo, preguntas) => {
    crearTest({ titulo, modo, origen: `#/bloque/${encodeURIComponent(bloque.id)}`, preguntas });
    ir("/test");
  };

  // "Practicar" una parte: primero las pendientes (falladas o sin hacer),
  // y si quedan huecos, el resto. 25 preguntas en modo práctica.
  const practicarParte = (parte) => {
    const base = { partes: [parte], cuantas: TAMANO_POR_DEFECTO, estado };
    const pendientes = elegirPreguntas(bloque.preguntas, { ...base, soloPendientes: true });
    const usadas = new Set(pendientes.map((p) => p.qid));
    const resto = elegirPreguntas(bloque.preguntas, { ...base, soloPendientes: false })
      .filter((p) => !usadas.has(p.qid));
    empezar(`${bloque.titulo}: ${PARTES[parte].corto}`, "practica",
      [...pendientes, ...resto].slice(0, TAMANO_POR_DEFECTO));
  };

  const titulo = bloque.curso ? `${bloque.titulo} · ${bloque.curso}` : bloque.titulo;

  raiz.replaceChildren(top, h("main", { class: "wrap" },
    h("p", { class: "crumbs" }, h("a", { href: "#/inicio" }, "Tus bloques"), " / ", h("b", {}, bloque.titulo)),
    h("div", { class: "block-head" },
      h("div", {}, h("h1", {}, titulo), bloque.descripcion && h("p", {}, bloque.descripcion)),
      h("div", { class: "total" },
        h("div", { class: "prog-row" }, h("span", {}, `${r.hechas} de ${r.total} preguntas`), h("b", {}, `${Math.round(r.pct)} %`)),
        h("div", { style: "margin-top:7px" }, barra(r.pct, bloque.color, "Progreso del bloque")))),

    h("div", { class: "layout" },
      h("div", {},
        h("section", { class: "panel", "aria-label": "Partes del bloque" },
          partes.length
            ? partes.map((p, i) => filaParte(p, i + 1, r.porParte[p], () => practicarParte(p)))
            : h("p", { class: "label", style: "padding:22px" }, "Este bloque aún no tiene preguntas. Pronto las tendrá.")),
        temasFlojos(r.porTema)),
      h("div", { class: "side-col" },
        configurador(bloque, partes, estado, empezar),
        h("section", { class: "panel fc-promo" },
          h("h2", {}, "Flashcards"),
          h("p", { class: "label" }, "Las mismas preguntas, sin opciones: intentas recordar la respuesta y el calendario decide cuándo vuelve cada una."),
          h("a", { class: "btn btn--ghost btn--block", href: `#/tarjetas/${encodeURIComponent(bloque.id)}`, style: "margin-top:14px" },
            "Flashcards de este bloque"))))));
}

function filaParte(parte, numero, datos = { total: 0, hechas: 0, pct: 0, acierto: null }, alPracticar) {
  const info = PARTES[parte];
  return h("div", { class: "part" },
    h("span", { class: "num", style: `background:var(--hl-${info.color})`, "aria-hidden": "true" }, String(numero)),
    h("div", {},
      h("h3", {}, info.nombre),
      h("p", {}, info.descripcion),
      h("div", { class: "meta" },
        h("span", {}, h("b", {}, String(datos.total)), " preguntas"),
        h("span", {}, h("b", {}, `${Math.round(datos.pct)} %`), " hechas"),
        h("span", {}, "Acierto ", h("b", {}, pct(datos.acierto)))),
      barra(datos.pct, info.color, `Progreso de ${info.nombre}`)),
    h("button", { class: "btn btn--ghost", type: "button", onclick: alPracticar, disabled: datos.total === 0 }, "Practicar"));
}

function temasFlojos(porTema) {
  return h("section", { class: "panel weak" },
    h("h2", {}, "Dónde fallas más"),
    porTema.length
      ? porTema.slice(0, 5).map((t) => filaPorcentaje(t.clave, t.acierto))
      : h("p", { class: "label", style: "margin-top:8px" },
          "Cuando respondas preguntas, aquí verás los temas en los que más fallas."),
    porTema.length > 0 && h("p", { style: "margin-top:14px" }, h("a", { class: "link", href: "#/dominio" }, "Ver el mapa de dominio")));
}

// Formulario "Hacer un test". Usa inputs reales (checkbox / radio) para
// que funcione con teclado y lectores de pantalla.
function configurador(bloque, partes, estado, empezar) {
  const boton = h("button", { class: "btn btn--block", type: "submit", style: "margin-top:18px" });
  const aviso = h("p", { class: "hint", role: "status" });

  const form = h("form", { class: "panel config", onsubmit: enviar, onchange: actualizar },
    h("h2", {}, "Hacer un test"),
    h("fieldset", { class: "opt-group" },
      h("legend", {}, "De qué partes"),
      partes.map((p) => h("label", { class: "check" },
        h("input", { type: "checkbox", name: "parte", value: p, checked: true }),
        h("span", {}, PARTES[p].nombre)))),
    h("fieldset", { class: "opt-group" },
      h("legend", {}, "Número de preguntas"),
      h("div", { class: "seg" }, TAMANOS_TEST.map((n) => h("label", {},
        h("input", { type: "radio", name: "cuantas", value: String(n), checked: n === TAMANO_POR_DEFECTO }),
        n === "todas" ? "Todas" : String(n))))),
    h("fieldset", { class: "opt-group" },
      h("legend", {}, "Modo"),
      h("label", { class: "mode" },
        h("input", { type: "radio", name: "modo", value: "practica", checked: true }),
        h("b", {}, "Práctica"), h("p", {}, "Corrige cada pregunta al momento, con explicación.")),
      h("label", { class: "mode" },
        h("input", { type: "radio", name: "modo", value: "simulacro" }),
        h("b", {}, "Simulacro"), h("p", {}, "Con tiempo, como el MIR. Corrige al final."))),
    h("div", { class: "opt-group" },
      h("label", { class: "check" },
        h("input", { type: "checkbox", name: "pendientes" }),
        h("span", {}, "Solo preguntas falladas o sin hacer"))),
    boton, aviso);

  // Lee el formulario y calcula qué preguntas saldrían
  function leer() {
    const datos = new FormData(form);
    const cuantas = datos.get("cuantas") === "todas" ? "todas" : Number(datos.get("cuantas"));
    const opciones = { partes: datos.getAll("parte"), cuantas, soloPendientes: datos.has("pendientes"), estado };
    return { modo: datos.get("modo"), preguntas: elegirPreguntas(bloque.preguntas, opciones), opciones };
  }

  function actualizar() {
    const { preguntas, opciones } = leer();
    const n = preguntas.length;
    boton.disabled = n === 0;
    boton.textContent = n === 0 ? "No hay preguntas" : n === 1 ? "Empezar test de 1" : `Empezar test de ${n}`;
    if (!opciones.partes.length) aviso.textContent = "Elige al menos una parte.";
    else if (n === 0) aviso.textContent = opciones.soloPendientes
      ? "¡No te queda ninguna pendiente en esas partes! Quita el filtro para repasar todas."
      : "Todavía no hay preguntas en esas partes.";
    else if (opciones.cuantas !== "todas" && n < opciones.cuantas) aviso.textContent = `Solo hay ${n} disponibles con estos filtros.`;
    else aviso.textContent = "";
  }

  function enviar(evento) {
    evento.preventDefault();
    const { modo, preguntas } = leer();
    if (!preguntas.length) return;
    empezar(modo === "simulacro" ? `Simulacro de ${bloque.titulo}` : `Test de práctica de ${bloque.titulo}`, modo, preguntas);
  }

  actualizar();
  return form;
}

