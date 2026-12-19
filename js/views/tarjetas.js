// =====================================================================
// views/tarjetas.js — flashcards con repetición espaciada
// ---------------------------------------------------------------------
// Cada pregunta del banco es también una tarjeta:
//   anverso: el enunciado (y las opciones, si la pregunta las necesita,
//            como en «¿cuál de las siguientes es falsa?»)
//   reverso: la respuesta correcta y la explicación
// Isa intenta recordar la respuesta ANTES de darle la vuelta (eso es lo
// que hace que se fije) y luego dice qué tal: Otra vez, Difícil, Bien o
// Fácil. fsrs.js decide cuándo vuelve a salir.
//
// Dos pantallas en esta vista:
//   1) Preparar: lo que toca hoy, tarjetas nuevas por bloque y ajustes.
//   2) Sesión: una tarjeta tras otra. "Otra vez" la vuelve a poner un
//      poco más adelante en la misma sesión.
// La sesión en curso se guarda en sessionStorage (sobrevive a recargar).
// =====================================================================
import { h, cabecera, rico, figuras, botonTema, barajar, etiqueta } from "../ui.js";
import { cargarTodos } from "../data.js";
import { leerProgreso, guardarRepaso, guardarAjustes, marcar, marcadasActivas } from "../store.js";
import { claveDe } from "../metrics.js";
import { estadosTarjetas, opciones, textoIntervalo, tocaHoy } from "../fsrs.js";
import { indicePreguntas, pendientesHoy, nuevasEmpezadasHoy, sinVer, actividadHoy } from "../estudio.js";
import { salir } from "../auth.js";
import { PARTES } from "../config.js";

const CLAVE_SESION = "em-tarjetas";
const TANDA = 50;   // repasos por sesión: si hay más, quedan para la siguiente tanda
const NOTAS = [
  { g: 1, nombre: "Otra vez", clase: "again" },
  { g: 2, nombre: "Difícil", clase: "hard" },
  { g: 3, nombre: "Bien", clase: "good" },
  { g: 4, nombre: "Fácil", clase: "easy" },
];
// Enunciados que no se entienden sin ver las opciones
const NECESITA_OPCIONES = /siguientes|señal[ea]|indique|cuál de (las|los|estas|estos)|falsa|incorrect|verdader|es correcta|son correctas|\bNO\b|afirmaci|opci[oó]n|excepto|menos (probable|frecuente|útil|indicad)/i;
export const necesitaOpciones = (p) => NECESITA_OPCIONES.test(p.enunciado);

const leerSesion = () => { try { return JSON.parse(sessionStorage.getItem(CLAVE_SESION) || "null"); } catch (e) { return null; } };
const guardarSesion = (s) => { try { sessionStorage.setItem(CLAVE_SESION, JSON.stringify(s)); } catch (e) {} };
const borrarSesion = () => { try { sessionStorage.removeItem(CLAVE_SESION); } catch (e) {} };

export async function pintar(raiz, { params, usuario, ir }) {
  raiz.replaceChildren(h("p", { class: "loading" }, "Preparando tus tarjetas…"));
  const bloques = await cargarTodos();
  const porClave = indicePreguntas(bloques);
  const sesion = leerSesion();
  if (sesion && sesion.usuario === usuario.id && sesion.cola.length) {
    return sesionTarjetas(raiz, { usuario, ir, bloques, porClave, sesion });
  }
  return preparar(raiz, { params, usuario, ir, bloques, porClave });
}

// ---------------------------------------------------------------------
// 1) Preparar
// ---------------------------------------------------------------------
function preparar(raiz, { params, usuario, ir, bloques, porClave }) {
  const progreso = leerProgreso(usuario.id);
  const ahora = Date.now();
  const estados = estadosTarjetas(progreso);
  const existentes = new Set(porClave.keys());
  const pendientes = pendientesHoy(estados, existentes, ahora);
  const aj = progreso.ajustes;
  const nuevasHoy = Math.max(0, aj.nuevasPorDia - nuevasEmpezadasHoy(progreso, ahora));
  const alSalir = () => { salir(); ir("/entrar"); };

  // Bloques "empezados" (con alguna tarjeta): de ahí salen las nuevas del repaso de hoy
  const empezados = bloques.filter((b) => b.preguntas.some((p) => estados.has(claveDe(b.id, p.id))));
  const fuenteNuevas = (empezados.length ? empezados : bloques).flatMap((b) => b.preguntas);
  const nuevasDisponibles = sinVer(fuenteNuevas, estados);
  const nuevasRepaso = Math.min(nuevasHoy, nuevasDisponibles.length);

  const empezar = (claves, titulo) => {
    if (!claves.length) return;
    guardarSesion({ usuario: usuario.id, titulo, cola: claves, total: claves.length, hechas: 0,
                    notas: { 1: 0, 2: 0, 3: 0, 4: 0 }, repeticiones: {}, inicio: Date.now(), volver: location.hash });
    pintar(raiz, { params, usuario, ir });
  };

  const repasoDeHoy = () => {
    const nuevas = barajar(nuevasDisponibles).slice(0, nuevasRepaso).map((p) => claveDe(p.bloque, p.id));
    const repasos = pendientes.slice(0, TANDA);
    empezar([...repasos, ...nuevas.slice(0, Math.max(5, TANDA - repasos.length))], "Repaso de hoy");
  };

  // --- Panel: tarjetas nuevas de un bloque/tema
  const elegido = bloques.find((b) => b.id === params?.id) || empezados[0] || bloques[0];
  const selBloque = h("select", { name: "bloque" },
    bloques.map((b) => h("option", { value: b.id, selected: b.id === elegido?.id }, b.titulo)));
  const selTema = h("select", { name: "tema" });
  const selCuantas = h("select", { name: "cuantas" },
    [5, 10, 20, 30].map((n) => h("option", { value: String(n), selected: n === 10 }, `${n} tarjetas`)));
  const infoNuevas = h("p", { class: "hint", role: "status" });
  const botonNuevas = h("button", { class: "btn", type: "submit" }, "Aprender nuevas");

  function temasDe(bloque) {
    const cuenta = new Map();
    for (const p of sinVer(bloque.preguntas, estados)) cuenta.set(p.tema || "Sin tema", (cuenta.get(p.tema || "Sin tema") || 0) + 1);
    return [...cuenta].sort(([a], [b]) => a.localeCompare(b, "es"));
  }
  function rellenarTemas() {
    const b = bloques.find((x) => x.id === selBloque.value);
    const temas = b ? temasDe(b) : [];
    const total = temas.reduce((s, [, n]) => s + n, 0);
    selTema.replaceChildren(h("option", { value: "" }, `Todos los temas (${total})`),
      temas.map(([t, n]) => h("option", { value: t }, `${t} (${n})`)));
    actualizarNuevas();
  }
  function candidatas() {
    const b = bloques.find((x) => x.id === selBloque.value);
    if (!b) return [];
    return sinVer(b.preguntas, estados).filter((p) => !selTema.value || (p.tema || "Sin tema") === selTema.value);
  }
  function actualizarNuevas() {
    const n = candidatas().length;
    botonNuevas.disabled = n === 0;
    infoNuevas.textContent = n === 0 ? "Ya has visto todas las preguntas de aquí: aparecerán en tu repaso cuando toque." : "";
  }
  selBloque.addEventListener("change", rellenarTemas);
  selTema.addEventListener("change", actualizarNuevas);

  const formNuevas = h("form", { class: "panel fc-new", onsubmit: (ev) => {
    ev.preventDefault();
    const lista = barajar(candidatas()).slice(0, Number(selCuantas.value)).map((p) => claveDe(p.bloque, p.id));
    const b = bloques.find((x) => x.id === selBloque.value);
    empezar(lista, `Nuevas de ${selTema.value || b.titulo}`);
  } },
    h("h2", {}, "Aprender tarjetas nuevas"),
    h("p", { class: "label" }, "Preguntas que todavía no has visto, como tarjetas. Después entran en tu calendario de repaso."),
    h("div", { class: "fc-fields" },
      h("label", { class: "field" }, "Bloque", selBloque),
      h("label", { class: "field" }, "Tema", selTema),
      h("label", { class: "field" }, "Cuántas", selCuantas)),
    h("div", { style: "margin-top:16px" }, botonNuevas), infoNuevas);
  rellenarTemas();

  // --- Ajustes
  const ajustes = h("form", { class: "panel fc-settings", onchange: (ev) => {
    const d = new FormData(ajustes);
    guardarAjustes(usuario.id, {
      nuevasPorDia: Number(d.get("nuevasPorDia")),
      objetivoDiario: Number(d.get("objetivoDiario")),
      preguntarSeguridad: d.has("preguntarSeguridad"),
    });
    if (ev.target.name === "nuevasPorDia") pintar(raiz, { params, usuario, ir });
  } },
    h("h2", {}, "Ajustes"),
    h("label", { class: "field" }, "Tarjetas nuevas al día en el repaso",
      h("select", { name: "nuevasPorDia" }, [0, 5, 10, 15, 20, 30].map((n) =>
        h("option", { value: String(n), selected: n === aj.nuevasPorDia }, n === 0 ? "Ninguna" : String(n))))),
    h("label", { class: "field" }, "Objetivo diario (preguntas + tarjetas)",
      h("select", { name: "objetivoDiario" }, [20, 30, 40, 60, 80, 100].map((n) =>
        h("option", { value: String(n), selected: n === aj.objetivoDiario }, String(n))))),
    h("label", { class: "check", style: "margin-top:14px" },
      h("input", { type: "checkbox", name: "preguntarSeguridad", checked: aj.preguntarSeguridad }),
      h("span", {}, "En los tests, preguntar «¿cuánta seguridad tienes?»")));

  const hechasHoy = actividadHoy(progreso, ahora);
  const totalHoy = pendientes.length + nuevasRepaso;

  raiz.replaceChildren(
    cabecera(usuario, progreso.reportes.length, alSalir, "repaso"),
    h("main", { class: "wrap" },
      h("div", { class: "res-head" },
        h("h1", {}, "Flashcards"),
        h("p", {}, "Intenta recordar la respuesta antes de darle la vuelta. Según lo bien que la sepas, la tarjeta vuelve en unos minutos o dentro de semanas.")),
      h("div", { class: "fc-grid" },
        h("section", { class: "panel fc-today" },
          h("h2", {}, "Repaso de hoy"),
          totalHoy
            ? h("p", { class: "fc-big" }, h("b", {}, String(totalHoy)), totalHoy === 1 ? " tarjeta" : " tarjetas")
            : h("p", { class: "fc-big" }, h("b", {}, "0"), " tarjetas"),
          h("p", { class: "label" },
            totalHoy
              ? `${pendientes.length} para repasar${nuevasRepaso ? ` y ${nuevasRepaso} nuevas` : ""}. Las preguntas que falles en los tests también aparecen aquí.`
              : estados.size
                ? "Has terminado por hoy. Puedes aprender tarjetas nuevas o hacer un test."
                : "Aún no tienes tarjetas. Empieza aprendiendo unas cuantas nuevas, o haz un test: lo que respondas entra en tu repaso."),
          h("button", { class: "btn btn--block", type: "button", style: "margin-top:16px", disabled: !totalHoy, onclick: repasoDeHoy },
            !totalHoy ? "Nada pendiente" : pendientes.length > TANDA ? `Empezar repaso (tanda de ${TANDA})` : "Empezar repaso"),
          pendientes.length > TANDA && h("p", { class: "label", style: "margin-top:8px" },
            `Van primero las que más se te están olvidando. Las demás quedan para la siguiente tanda.`),
          h("p", { class: "label", style: "margin-top:12px" }, `Hoy llevas ${hechasHoy} de tu objetivo de ${aj.objetivoDiario}.`)),
        formNuevas,
        ajustes)));
}

// ---------------------------------------------------------------------
// 2) Sesión
// ---------------------------------------------------------------------
function sesionTarjetas(raiz, { usuario, ir, bloques, porClave, sesion }) {
  const infoBloque = new Map(bloques.map((b) => [b.id, b]));
  let volteada = false;
  let verTodo = false;

  // Quitamos de la cola las que ya no existen
  sesion.cola = sesion.cola.filter((k) => porClave.has(k));
  if (!sesion.cola.length) { borrarSesion(); return ir("/tarjetas"); }

  function terminar() {
    borrarSesion();
    resumen(raiz, { usuario, ir, sesion, porClave });
  }

  function puntuar(g) {
    if (!volteada) return;
    const k = sesion.cola[0];
    guardarRepaso(usuario.id, k, g);
    sesion.cola.shift();
    sesion.notas[g]++;
    if (g === 1 && (sesion.repeticiones[k] || 0) < 3) {
      // "Otra vez": vuelve dentro de unas tarjetas (como los 10 minutos de Anki)
      sesion.repeticiones[k] = (sesion.repeticiones[k] || 0) + 1;
      sesion.cola.splice(Math.min(sesion.cola.length, 6), 0, k);
    } else {
      sesion.hechas++;
    }
    volteada = false; verTodo = false;
    guardarSesion(sesion);
    if (!sesion.cola.length) return terminar();
    dibujar();
    window.scrollTo(0, 0);
  }

  function voltear() { volteada = true; dibujar(); }

  function dibujar() {
    const k = sesion.cola[0];
    const p = porClave.get(k);
    const b = infoBloque.get(p.bloque);
    const progreso = leerProgreso(usuario.id);
    const tarjeta = estadosTarjetas(progreso).get(k) || null;
    const o = opciones(tarjeta, Date.now());
    const estaMarcada = marcadasActivas(progreso).has(k);
    const conOpciones = necesitaOpciones(p);
    const explicacion = Array.isArray(p.explicacion) ? p.explicacion : p.explicacion ? [p.explicacion] : [];
    const quedan = sesion.cola.length;
    const url = typeof p.url === "string" && /^https?:\/\//.test(p.url) ? p.url : null;

    const barra = h("div", { class: "qbar qbar--wide" }, h("div", { class: "qbar__in" },
      h("span", {}, h("b", {}, String(sesion.hechas)), ` hechas · ${quedan} ${quedan === 1 ? "queda" : "quedan"}`),
      h("div", { class: "stroke", role: "progressbar", "aria-label": "Tarjetas hechas", "aria-valuemin": "0",
                 "aria-valuemax": String(sesion.total), "aria-valuenow": String(sesion.hechas) },
        h("span", { style: `width:${(sesion.hechas / Math.max(1, sesion.hechas + quedan)) * 100}%;background:var(--bar-green)` })),
      h("span", { class: "qbar__end" }, botonTema(),
        h("button", { class: "link", type: "button", onclick: terminar }, "Terminar"))));

    const anverso = h("div", { class: "fc-front" },
      h("div", { class: "qtags" },
        b && h("span", { class: `chip chip--${b.color}` }, b.titulo),
        h("span", { class: `chip chip--${PARTES[p.parte].color}` }, PARTES[p.parte].corto),
        p.tema && h("span", { class: "chip" }, p.tema),
        h("span", { class: "chip" }, tarjeta ? "Repaso" : "Nueva")),
      h("p", { class: "qtext" }, rico(p.enunciado)),
      figuras(p),
      conOpciones && h("ol", { class: "fc-opts" }, p.opciones.map((t, i) =>
        h("li", { class: volteada && i + 1 === p.correcta ? "is-ok" : null }, h("span", { class: "n" }, etiqueta(p, i + 1)), h("span", {}, rico(t))))));

    const reverso = volteada && h("div", { class: "fc-back", "aria-live": "polite" },
      h("p", { class: "fc-label" }, "Respuesta"),
      h("p", { class: "fc-answer" }, h("span", { class: "txt" }, rico(p.opciones[p.correcta - 1]))),
      explicacion[0] && h("p", { class: "fc-why" }, rico(explicacion[0])),
      explicacion.length > 1 && (verTodo
        ? explicacion.slice(1).map((t) => h("p", { class: "fc-why fc-why--more" }, rico(t)))
        : h("button", { class: "link", type: "button", onclick: () => { verTodo = true; dibujar(); } }, "Ver por qué no son las otras")),
      (p.fuente || url) && h("p", { class: "src" }, "Fuente: ",
        url ? h("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, p.fuente || url) : p.fuente));

    const acciones = volteada
      ? h("div", { class: "fc-rate", role: "group", "aria-label": "¿Qué tal la sabías?" },
          NOTAS.map(({ g, nombre, clase }) => h("button", { class: `fc-btn fc-btn--${clase}`, type: "button", "data-g": String(g), onclick: () => puntuar(g) },
            h("b", {}, nombre), h("small", {}, textoIntervalo(o[g].dias)), h("kbd", { "aria-hidden": "true" }, String(g)))))
      : h("button", { class: "btn btn--block fc-show", type: "button", onclick: voltear }, "Mostrar respuesta");

    const lateral = h("aside", { class: "panel fc-side" },
      h("h2", {}, sesion.titulo),
      h("dl", { class: "fc-stats" },
        h("div", {}, h("dt", {}, "Hechas"), h("dd", {}, String(sesion.hechas))),
        h("div", {}, h("dt", {}, "Quedan"), h("dd", {}, String(quedan))),
        h("div", {}, h("dt", {}, "Otra vez"), h("dd", {}, String(sesion.notas[1])))),
      h("button", { class: "link", type: "button", style: "margin-top:14px", "aria-pressed": String(estaMarcada),
        onclick: () => { marcar(usuario.id, k, !estaMarcada); dibujar(); } },
        estaMarcada ? "Quitar del cuaderno de errores" : "Guardar en el cuaderno de errores"),
      h("p", { class: "label fc-keys" }, "Teclado: espacio para dar la vuelta, 1–4 para responder."));

    raiz.replaceChildren(barra,
      h("main", { class: "fc-wrap" },
        h("section", { class: `panel fc-card${volteada ? " is-flipped" : ""}` }, anverso, reverso, h("div", { class: "fc-actions" }, acciones)),
        lateral),
      h("div", { class: "sticky" }, acciones.cloneNode(true)));
    // La copia fija del móvil necesita sus propios clics
    raiz.querySelectorAll(".sticky .fc-btn").forEach((el) => el.addEventListener("click", () => puntuar(Number(el.dataset.g))));
    raiz.querySelector(".sticky .fc-show")?.addEventListener("click", voltear);
    window.emTema?.etiquetar();
  }

  function teclado(ev) {
    if (ev.target.closest("textarea, input, select")) return;
    if ((ev.key === " " || ev.key === "Enter") && !volteada && !ev.target.closest("button, a")) { ev.preventDefault(); voltear(); }
    else if (volteada && /^[1-4]$/.test(ev.key)) puntuar(Number(ev.key));
  }

  dibujar();
  document.addEventListener("keydown", teclado);
  return () => document.removeEventListener("keydown", teclado);
}

// ---------------------------------------------------------------------
// Resumen al terminar
// ---------------------------------------------------------------------
function resumen(raiz, { usuario, ir, sesion, porClave }) {
  const progreso = leerProgreso(usuario.id);
  const estados = estadosTarjetas(progreso);
  const manana = Date.now() + 86400000;
  const paraManana = [...estados].filter(([k, t]) => porClave.has(k) && tocaHoy(t, manana)).length;
  const alSalir = () => { salir(); ir("/entrar"); };
  const total = Object.values(sesion.notas).reduce((a, b) => a + b, 0);
  const minutos = Math.max(1, Math.round((Date.now() - sesion.inicio) / 60000));

  raiz.replaceChildren(
    cabecera(usuario, progreso.reportes.length, alSalir, "repaso"),
    h("main", { class: "wrap" },
      h("div", { class: "res-head" },
        h("h1", {}, sesion.hechas ? "Sesión terminada" : "Sesión cerrada"),
        h("p", {}, `${sesion.hechas} ${sesion.hechas === 1 ? "tarjeta" : "tarjetas"} en ${minutos} min.`)),
      h("section", { class: "panel stats score", "aria-label": "Resumen" },
        NOTAS.map(({ g, nombre }) => h("div", { class: "stat" }, h("small", {}, nombre), h("b", {}, String(sesion.notas[g])),
          h("small", {}, total ? `${Math.round((sesion.notas[g] / total) * 100)} % de tus respuestas` : "—")))),
      h("p", { class: "label", style: "margin-top:16px" },
        paraManana ? `Mañana te tocarán unas ${paraManana} tarjetas.` : "Mañana no tienes tarjetas pendientes."),
      h("div", { class: "res-actions" },
        h("a", { class: "btn", href: "#/tarjetas" }, "Volver a flashcards"),
        h("a", { class: "btn btn--ghost", href: "#/inicio" }, "Ir al inicio"))));
}
