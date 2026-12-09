// =====================================================================
// views/reportes.js — errores que Isa ha reportado en preguntas
// ---------------------------------------------------------------------
// Como no hay servidor, los reportes se quedan en su navegador. Desde
// aquí puede copiarlos todos de una vez y mandártelos (WhatsApp, email…)
// para que corrijas las preguntas en los JSON.
// =====================================================================
import { h, cabecera } from "../ui.js";
import { leerProgreso, borrarReporte } from "../store.js";
import { salir } from "../auth.js";

export function pintar(raiz, { usuario, ir }) {
  const { reportes } = leerProgreso(usuario.id);
  const alSalir = () => { salir(); ir("/entrar"); };
  const estado = h("p", { class: "label", role: "status", style: "margin-top:10px" });

  const texto = () => reportes.map((r) =>
    `[${r.bloque} / ${r.qid}] ${r.enunciado}…\n→ ${r.nota}`).join("\n\n");

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto());
      estado.textContent = "Copiados. Ya puedes pegarlos en un mensaje para David.";
    } catch (e) {
      estado.textContent = "El navegador no deja copiar automáticamente: selecciona el texto y cópialo a mano.";
    }
  };

  raiz.replaceChildren(
    cabecera(usuario, reportes.length, alSalir),
    h("main", { class: "wrap" },
      h("p", { class: "crumbs" }, h("a", { href: "#/inicio" }, "Tus bloques"), " / ", h("b", {}, "Reportes")),
      h("div", { class: "res-head" },
        h("h1", {}, "Errores reportados"),
        h("p", {}, "Se guardan en este navegador. Cópialos y mándaselos a David para que corrija las preguntas.")),
      reportes.length
        ? [h("div", { style: "margin-top:18px" }, h("button", { class: "btn", type: "button", onclick: copiar }, "Copiar todos")),
           estado,
           h("section", { class: "panel reports" }, reportes.map((r) => h("div", { class: "row" },
             h("span", { class: "label" }, `${r.bloque} · ${r.qid} · ${new Date(r.fecha).toLocaleDateString("es-ES")}`),
             h("p", {}, h("b", {}, r.enunciado + "…")),
             h("p", {}, r.nota),
             h("button", { class: "link", type: "button", style: "margin-top:8px",
               onclick: () => { borrarReporte(usuario.id, r.id); pintar(raiz, { usuario, ir }); } },
               "Borrar (ya está corregido)"))))]
        : h("div", { class: "panel empty", style: "margin-top:24px" },
            h("h3", {}, "No hay reportes"),
            h("p", {}, "Si ves una pregunta con un error, pulsa «Reportar un error» debajo de ella."))));
}
