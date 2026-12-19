// =====================================================================
// views/test.js — hacer un test (modo práctica y modo simulacro)
// ---------------------------------------------------------------------
// Cómo funciona esta pantalla:
//   - El estado del test vive en sessionStorage (test-state.js).
//   - Cada vez que algo cambia (marca una opción, pasa de pregunta…)
//     guardamos el estado y llamamos a dibujar(), que vuelve a pintar
//     la pantalla entera. Es la idea de React, pero a mano: "la pantalla
//     es una función del estado".
//   - Un setInterval actualiza el reloj cada segundo. pintar() devuelve
//     una función que lo para al salir de la pantalla (si no, seguiría
//     corriendo en segundo plano).
//
// Práctica:  marca → "Comprobar respuesta" → explicación → "Siguiente".
// Simulacro: marca (o deja en blanco) y avanza; corrige todo al final.
//            Si se acaba el tiempo, termina solo.
// =====================================================================
import { h, etiqueta, rico, botonTema, reloj, figuras } from "../ui.js";
import { cargarBloque } from "../data.js";
import { guardarTest, guardarReporte, nuevoId, leerProgreso, marcar as guardarEnCuaderno, guardarNota, marcadasActivas, notaDe } from "../store.js";
import { SEGURIDADES } from "../estudio.js";
import { leerTest, guardarEstado, borrarTest } from "../test-state.js";
import { claveDe } from "../metrics.js";
import { PARTES } from "../config.js";

export async function pintar(raiz, { usuario, ir }) {
  let e = leerTest();
  if (!e) {
    raiz.replaceChildren(h("main", { class: "wrap" },
      h("div", { class: "panel empty" },
        h("h3", {}, "No hay ningún test en curso"),
        h("p", {}, "Elige un bloque y pulsa «Empezar test»."),
        h("p", { style: "margin-top:18px" }, h("a", { class: "btn", href: "#/inicio" }, "Ir a tus bloques")))));
    return;
  }

  raiz.replaceChildren(h("p", { class: "loading" }, "Preparando el test…"));

  // Cargamos los bloques implicados y montamos un "diccionario" clave → pregunta
  const idsBloques = [...new Set(e.preguntas.map((p) => p.bloque))];
  const bloques = (await Promise.all(idsBloques.map(cargarBloque))).filter(Boolean);
  const porClave = new Map();
  const infoBloque = new Map(bloques.map((b) => [b.id, b]));
  for (const b of bloques) for (const p of b.preguntas) porClave.set(claveDe(b.id, p.id), p);

  // Si alguna pregunta ya no existe (se borró del JSON), la quitamos del test
  const existe = e.preguntas.map((p) => porClave.has(claveDe(p.bloque, p.qid)));
  if (existe.includes(false)) {
    const filtrar = (lista) => lista.filter((_, i) => existe[i]);
    e = { ...e, preguntas: filtrar(e.preguntas), respuestas: filtrar(e.respuestas), corregidas: filtrar(e.corregidas) };
    e.indice = Math.min(e.indice, Math.max(0, e.preguntas.length - 1));
    guardarEstado(e);
  }
  if (!e.preguntas.length) {
    borrarTest();
    return ir("/inicio");
  }

  const esSimulacro = e.modo === "simulacro";
  // Seguridad («Lo sé / Dudo / Ni idea») de cada pregunta. Tests empezados
  // antes de esta función no la tienen: la creamos vacía.
  if (!Array.isArray(e.seguridad) || e.seguridad.length !== e.preguntas.length) e.seguridad = e.preguntas.map(() => null);
  const preguntarSeguridad = leerProgreso(usuario.id).ajustes.preguntarSeguridad;
  const pregunta = (i) => porClave.get(claveDe(e.preguntas[i].bloque, e.preguntas[i].qid));
  const volver = () => (e.origen || "#/inicio").replace(/^#/, "");

  // Estado "de pantalla" que no hace falta guardar
  let confirmando = false;   // se ve el cuadro "¿Terminar?"
  let reportando = false;    // se ve el formulario de reporte
  let anotando = false;      // se ve el cuadro de nota personal
  const reportadas = new Set();
  let relojEl = null;
  let terminado = false;

  const segundos = () => (Date.now() - e.inicio) / 1000;

  // ---------------------------------------------------------- acciones
  function cambiar(mutar) {
    mutar();
    guardarEstado(e);
    dibujar();
  }

  function marcar(n) {
    const i = e.indice;
    if (e.corregidas[i]) return;
    // En simulacro, pulsar otra vez la misma opción la desmarca (en blanco)
    cambiar(() => { e.respuestas[i] = esSimulacro && e.respuestas[i] === n ? null : n; });
  }

  function elegirSeguridad(id) {
    const i = e.indice;
    if (!esSimulacro && e.corregidas[i]) return;
    cambiar(() => { e.seguridad[i] = e.seguridad[i] === id ? null : id; });
  }

  function comprobar() {
    cambiar(() => { e.corregidas[e.indice] = true; });
    mostrarExplicacion();
  }

  function dejarEnBlanco() {
    cambiar(() => { e.respuestas[e.indice] = null; e.corregidas[e.indice] = true; });
    mostrarExplicacion();
  }

  // En el móvil la explicación queda por debajo de la pantalla: la acercamos
  // (sin animación si el usuario ha pedido reducir el movimiento).
  function mostrarExplicacion() {
    const suave = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    raiz.querySelector(".explain")?.scrollIntoView({ behavior: suave ? "smooth" : "auto", block: "nearest" });
  }

  function irA(i) {
    if (i < 0 || i >= e.preguntas.length) return;
    reportando = false;
    anotando = false;
    confirmando = false;
    cambiar(() => { e.indice = i; });
    window.scrollTo(0, 0);
  }

  function siguiente() {
    if (e.indice < e.preguntas.length - 1) irA(e.indice + 1);
    else if (esSimulacro) { confirmando = true; dibujar(); }
    else terminar();
  }

  function terminar() {
    if (terminado) return;
    terminado = true;
    // En práctica solo cuentan las corregidas; en simulacro, todas
    // (las no respondidas cuentan como en blanco, igual que en el MIR).
    const items = e.preguntas
      .map((ref, i) => ({ ref, i, p: pregunta(i) }))
      .filter(({ i }) => esSimulacro || e.corregidas[i])
      .map(({ ref, i, p }) => ({
        bloque: ref.bloque, qid: ref.qid, parte: p.parte, tema: p.tema || null,
        eleccion: e.respuestas[i], correcta: p.correcta,
        ...(e.seguridad[i] ? { seguridad: e.seguridad[i] } : {}),
      }));
    borrarTest();
    if (!items.length) return ir(volver());

    const duracion = Math.round(e.limite ? Math.min(segundos(), e.limite) : segundos());
    const test = { id: e.id, titulo: e.titulo, modo: e.modo, origen: e.origen, fecha: new Date().toISOString(),
                   duracion, bloques: [...new Set(items.map((it) => it.bloque))], items };
    if (!guardarTest(usuario.id, test)) {
      alertaGuardado(raiz);
      return;
    }
    ir(`/resultados/${test.id}`);
  }

  function enviarReporte(nota) {
    const ref = e.preguntas[e.indice];
    const p = pregunta(e.indice);
    guardarReporte(usuario.id, { id: nuevoId(), bloque: ref.bloque, qid: ref.qid, nota: nota.trim(),
                                 enunciado: p.enunciado.slice(0, 160), fecha: new Date().toISOString() });
    reportadas.add(e.indice);
    reportando = false;
    dibujar();
  }

  // ---------------------------------------------------------- pintado
  function dibujar() {
    // Recordamos qué tenía el foco para devolvérselo tras repintar
    const foco = document.activeElement?.dataset?.foco;

    const i = e.indice;
    const p = pregunta(i);
    const elegida = e.respuestas[i];
    const corregida = !esSimulacro && e.corregidas[i];
    const respondidas = esSimulacro
      ? e.respuestas.filter((r) => r != null).length
      : e.corregidas.filter(Boolean).length;
    const b = infoBloque.get(e.preguntas[i].bloque);

    relojEl = h("span", { class: "timer", "aria-label": esSimulacro ? "Tiempo restante" : "Tiempo" });

    const barraSuperior = h("div", { class: "qbar" }, h("div", { class: "qbar__in" },
      h("span", {}, h("b", {}, h("span", { class: "only-desktop" }, "Pregunta "), String(i + 1)), ` de ${e.preguntas.length}`),
      h("div", { class: "stroke", role: "progressbar", "aria-label": "Preguntas respondidas",
                 "aria-valuemin": "0", "aria-valuemax": String(e.preguntas.length), "aria-valuenow": String(respondidas) },
        h("span", { style: `width:${(respondidas / e.preguntas.length) * 100}%;background:var(--bar-lilac)` })),
      h("span", { class: "qbar__end" },
        relojEl, botonTema(),
        h("button", { class: "link", type: "button", "data-foco": "terminar",
                      onclick: () => { confirmando = true; dibujar(); } }, "Terminar"))));

    // Opciones
    const opciones = p.opciones.map((texto, k) => {
      const n = k + 1;
      let clase = "opt", porque = null;
      if (corregida) {
        if (n === p.correcta) { clase += " ok"; porque = elegida === n ? "Tu respuesta · correcta" : "Correcta"; }
        else if (n === elegida) { clase += " bad"; porque = "Tu respuesta"; }
        else clase += " dim";
      } else if (n === elegida) clase += " sel";
      return h("button", { class: clase, type: "button", disabled: corregida, "data-foco": `opt${n}`,
                           "aria-pressed": String(n === elegida), onclick: () => marcar(n) },
        h("span", { class: "n", "aria-hidden": "true" }, etiqueta(p, n)),
        h("span", {}, h("span", { class: "sr-only" }, `Opción ${etiqueta(p, n)}: `), h("span", { class: "txt" }, rico(texto))),
        porque ? h("span", { class: "why" }, porque) : h("span"));
    });

    // Acción principal (cambia según el modo y el momento)
    let principal;
    if (esSimulacro) {
      const ultima = i === e.preguntas.length - 1;
      principal = h("button", { class: "btn", type: "button", "data-foco": "principal", onclick: siguiente },
        ultima ? "Terminar y corregir" : "Siguiente");
    } else if (corregida) {
      const ultima = i === e.preguntas.length - 1;
      principal = h("button", { class: "btn", type: "button", "data-foco": "principal", onclick: siguiente },
        ultima ? "Ver resultados" : "Siguiente pregunta");
    } else {
      principal = h("button", { class: "btn", type: "button", "data-foco": "principal",
                                disabled: elegida == null, onclick: comprobar }, "Comprobar respuesta");
    }
    // En el móvil, la misma acción va fija abajo. Es una copia que, al
    // pulsarla, "pulsa" el botón original (que está oculto en móvil).
    const principalMovil = principal.cloneNode(true);
    principalMovil.removeAttribute("data-foco");
    principalMovil.addEventListener("click", () => principal.click());

    // Pie: reportar (izquierda) y botones (derecha)
    const izquierda = reportadas.has(i)
      ? h("span", { class: "label", role: "status" }, "Reporte guardado. ¡Gracias!")
      : (corregida || esSimulacro)
        ? h("button", { class: "link", type: "button", "data-foco": "reportar",
                        onclick: () => { reportando = !reportando; dibujar(); } }, "Reportar un error en esta pregunta")
        : h("button", { class: "link", type: "button", "data-foco": "blanco", onclick: dejarEnBlanco }, "Dejar en blanco");

    const derecha = h("div", { class: "qfoot__right" },
      esSimulacro && h("button", { class: "btn btn--ghost", type: "button", "data-foco": "anterior",
                                   disabled: i === 0, onclick: () => irA(i - 1) }, "Anterior"),
      h("span", { class: "main-action" }, principal));

    raiz.replaceChildren(
      barraSuperior,
      h("main", { class: "qwrap" },
        h("div", { class: "qtags" },
          b && h("span", { class: `chip chip--${b.color}` }, b.titulo),
          h("span", { class: `chip chip--${PARTES[p.parte].color}` }, PARTES[p.parte].corto),
          p.tema && h("span", { class: "chip" }, p.tema)),
        h("p", { class: "qtext" }, rico(p.enunciado)),
        figuras(p),
        h("div", { class: "opts", role: "group", "aria-label": "Opciones" }, opciones),
        preguntarSeguridad && !corregida && selectorSeguridad(i),
        corregida && explicacion(p, elegida),
        corregida && cuaderno(i),
        reportando && formularioReporte(enviarReporte, () => { reportando = false; dibujar(); }),
        confirmando && cuadroTerminar(),
        h("div", { class: "qfoot" }, izquierda, derecha),
        esSimulacro && navegador()),
      h("div", { class: "sticky" }, principalMovil));

    actualizarReloj();
    if (foco) raiz.querySelector(`[data-foco="${foco}"]:not(:disabled)`)?.focus();
    window.emTema?.etiquetar();
  }

  function explicacion(p, elegida) {
    const acierto = elegida === p.correcta;
    const [c, el] = [etiqueta(p, p.correcta), etiqueta(p, elegida)];
    const titulo = elegida == null ? `La correcta es la ${c}`
      : acierto ? `Correcto: es la ${c}` : `Es la ${c}, no la ${el}`;
    const parrafos = Array.isArray(p.explicacion) ? p.explicacion : p.explicacion ? [p.explicacion] : [];
    // Solo enlazamos URLs http(s): así un "javascript:..." en el JSON no se ejecutaría
    const url = typeof p.url === "string" && /^https?:\/\//.test(p.url) ? p.url : null;
    return h("section", { class: `panel explain${elegida == null ? " is-blank" : acierto ? "" : " is-bad"}`, "aria-live": "polite" },
      h("h3", {}, titulo),
      parrafos.map((t) => h("p", {}, rico(t))),
      (p.fuente || url) && h("p", { class: "src" }, "Fuente: ",
        url ? h("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, p.fuente || url) : p.fuente));
  }

  // «¿Cuánta seguridad tienes?»: se marca antes de comprobar
  function selectorSeguridad(i) {
    const elegida = e.seguridad[i];
    return h("fieldset", { class: "panel certainty" },
      h("legend", {}, "¿Cuánta seguridad tienes?"),
      h("div", { class: "certainty__opts" }, SEGURIDADES.map((s) =>
        h("button", { type: "button", class: `certainty__btn${elegida === s.id ? " is-on" : ""}`, "data-foco": `seg-${s.id}`,
                      "aria-pressed": String(elegida === s.id), onclick: () => elegirSeguridad(s.id) },
          h("b", {}, s.nombre), h("small", {}, s.corto)))),
      h("p", { class: "label" }, elegida === "duda"
        ? "Si dudas entre dos, responder compensa: en el MIR, acertar el 50 % suma de media +0,33 por pregunta."
        : elegida === "nidea"
          ? "A ciegas entre cuatro, el MIR te da de media 0 puntos: lo mismo que dejarla en blanco."
          : "Marcarlo es opcional. Sirve para ver qué sabes de verdad y qué aciertas por suerte."));
  }

  // Guardar en el cuaderno de errores y nota personal (tras corregir)
  function cuaderno(i) {
    const ref = e.preguntas[i];
    const k = claveDe(ref.bloque, ref.qid);
    const prog = leerProgreso(usuario.id);
    const estaMarcada = marcadasActivas(prog).has(k);
    const nota = notaDe(prog, k);
    if (anotando) {
      const area = h("textarea", { name: "nota", placeholder: "Por ejemplo: el medular sale de las células C, por eso no sirve la tiroglobulina." }, nota);
      queueMicrotask(() => area.focus());
      return h("form", { class: "panel report", onsubmit: (ev) => {
        ev.preventDefault();
        guardarNota(usuario.id, k, area.value);
        anotando = false;
        dibujar();
      } },
        h("label", { class: "label" }, "Tu nota: por qué fallaste o cómo recordarla", area),
        h("div", { class: "report__actions" },
          h("button", { class: "btn btn--small", type: "submit" }, "Guardar nota"),
          h("button", { class: "btn btn--ghost btn--small", type: "button", onclick: () => { anotando = false; dibujar(); } }, "Cancelar")));
    }
    return h("div", { class: "notebook" },
      nota && h("p", { class: "notebook__note" }, h("b", {}, "Tu nota: "), nota),
      h("div", { class: "notebook__actions" },
        h("button", { class: "link", type: "button", "data-foco": "marcar", "aria-pressed": String(estaMarcada),
          onclick: () => { guardarEnCuaderno(usuario.id, k, !estaMarcada); dibujar(); } },
          estaMarcada ? "Quitar del cuaderno de errores" : "Guardar en el cuaderno de errores"),
        h("button", { class: "link", type: "button", "data-foco": "nota", onclick: () => { anotando = true; dibujar(); } },
          nota ? "Editar nota" : "Añadir una nota")));
  }

  function cuadroTerminar() {
    let texto;
    if (esSimulacro) {
      const blancas = e.respuestas.filter((r) => r == null).length;
      texto = blancas === 0 ? "Has respondido todas. ¿Corregimos?"
        : `Te ${blancas === 1 ? "queda 1 pregunta" : `quedan ${blancas} preguntas`} sin responder: contarán como en blanco.`;
    } else {
      const hechas = e.corregidas.filter(Boolean).length;
      texto = hechas === 0 ? "Aún no has corregido ninguna pregunta: si terminas ahora, este test no se guarda."
        : `Solo cuentan las ${hechas === 1 ? "1 pregunta corregida" : `${hechas} preguntas corregidas`}.`;
    }
    return h("div", { class: "panel confirm", role: "alertdialog", "aria-label": "Terminar el test" },
      h("div", {}, h("b", {}, "¿Terminar el test?"), h("p", { class: "label" }, texto)),
      h("div", { style: "display:flex;gap:10px" },
        h("button", { class: "btn btn--ghost", type: "button", "data-foco": "seguir",
                      onclick: () => { confirmando = false; dibujar(); } }, "Seguir"),
        h("button", { class: "btn", type: "button", "data-foco": "confirmar", onclick: terminar },
          esSimulacro ? "Terminar y corregir" : "Terminar")));
  }

  function navegador() {
    return h("nav", { class: "qnav", "aria-label": "Ir a una pregunta" },
      e.preguntas.map((_, k) => h("button", {
        type: "button",
        class: [e.respuestas[k] != null && "is-answered", k === e.indice && "is-current"].filter(Boolean).join(" "),
        "aria-label": `Pregunta ${k + 1}${e.respuestas[k] != null ? ", respondida" : ""}`,
        "aria-current": k === e.indice ? "true" : null,
        onclick: () => irA(k),
      }, String(k + 1))));
  }

  function actualizarReloj() {
    if (!relojEl) return;
    if (esSimulacro) {
      const quedan = e.limite - segundos();
      relojEl.textContent = reloj(quedan);
      relojEl.classList.toggle("is-low", quedan <= 300);
      if (quedan <= 0) terminar();
    } else {
      relojEl.textContent = reloj(segundos());
    }
  }

  // Atajos de teclado: 1-5 (o a-e en los bloques con letras) marcan,
  // Enter = acción principal, ← → en simulacro
  function teclado(ev) {
    if (ev.target.closest("textarea, input")) return;
    const p = pregunta(e.indice);
    const letra = p.letras && /^[a-h]$/i.test(ev.key) && !ev.ctrlKey && !ev.metaKey ? ev.key.toLowerCase().charCodeAt(0) - 96 : null;
    if (/^[1-9]$/.test(ev.key) && Number(ev.key) <= p.opciones.length) {
      marcar(Number(ev.key));
    } else if (letra && letra <= p.opciones.length) {
      marcar(letra);
    } else if (ev.key === "Enter" && !ev.target.closest("button, a")) {
      raiz.querySelector('[data-foco="principal"]:not(:disabled)')?.click();
    } else if (esSimulacro && ev.key === "ArrowRight" && !ev.target.closest("button")) {
      irA(e.indice + 1);
    } else if (esSimulacro && ev.key === "ArrowLeft" && !ev.target.closest("button")) {
      irA(e.indice - 1);
    }
  }

  dibujar();
  const intervalo = setInterval(actualizarReloj, 1000);
  document.addEventListener("keydown", teclado);

  // El router llamará a esto al salir de la pantalla
  return () => {
    clearInterval(intervalo);
    document.removeEventListener("keydown", teclado);
  };
}

function formularioReporte(alEnviar, alCancelar) {
  const area = h("textarea", { name: "nota", required: true,
    placeholder: "Por ejemplo: la opción correcta debería ser la 3 porque…" });
  const form = h("form", { class: "panel report", onsubmit: (ev) => {
    ev.preventDefault();
    if (area.value.trim()) alEnviar(area.value);
    else area.focus();
  } },
    h("label", { class: "label" }, "¿Qué está mal en esta pregunta?", area),
    h("div", { class: "report__actions" },
      h("button", { class: "btn btn--small", type: "submit" }, "Guardar reporte"),
      h("button", { class: "btn btn--ghost btn--small", type: "button", onclick: alCancelar }, "Cancelar")));
  queueMicrotask(() => area.focus());
  return form;
}

function alertaGuardado(raiz) {
  raiz.replaceChildren(h("main", { class: "wrap" },
    h("div", { class: "panel empty" },
      h("h3", {}, "No se ha podido guardar el test"),
      h("p", {}, "El navegador no deja guardar datos (¿modo privado o almacenamiento lleno?). Prueba en una ventana normal."),
      h("p", { style: "margin-top:18px" }, h("a", { class: "btn", href: "#/inicio" }, "Volver al inicio")))));
}
