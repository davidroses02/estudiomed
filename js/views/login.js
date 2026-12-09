// =====================================================================
// views/login.js — pantalla "Entrar"
// =====================================================================
import { h, botonTema } from "../ui.js";
import { entrar } from "../auth.js";

// Cada vista exporta pintar(raiz, contexto). El router la llama.
export function pintar(raiz, { ir }) {
  const error = h("p", { class: "form-error", role: "alert", hidden: true },
    "Usuario o contraseña incorrectos.");

  // Usamos un <form> de verdad: así funciona "Enter" para enviar y el
  // gestor de contraseñas del navegador puede recordarla.
  const form = h("form", { class: "login-card", novalidate: true, onsubmit: alEnviar },
    h("h1", {}, "Entrar"),
    h("p", { class: "sub" }, "Accede a tus bloques de estudio."),
    h("label", { class: "field" }, "Usuario",
      h("input", { name: "usuario", autocomplete: "username", autocapitalize: "none", spellcheck: "false", required: true })),
    h("label", { class: "field" }, "Contraseña",
      h("input", { name: "clave", type: "password", autocomplete: "current-password", required: true })),
    error,
    h("button", { class: "btn btn--block", type: "submit", style: "margin-top:26px" }, "Entrar"));

  function alEnviar(evento) {
    evento.preventDefault();   // que el formulario no recargue la página
    const datos = new FormData(form);
    if (entrar(datos.get("usuario"), datos.get("clave"))) {
      ir("/inicio");
    } else {
      error.hidden = false;
      form.elements.clave.value = "";
      form.elements.clave.focus();
    }
  }

  raiz.replaceChildren(
    h("div", { class: "login-page" },
      h("aside", { class: "login-side" },
        h("span", { class: "mark" }, "Estudio", h("i", {}, "Med")),
        h("p", { class: "login-quote" }, "Preguntas tipo MIR hechas a partir de ",
          h("span", {}, "tus propios apuntes"), ", por bloques y a tu ritmo."),
        h("p", { class: "login-note" }, "Hecho por David para Isa.")),
      h("main", { class: "login-main" }, botonTema(), form)));

  form.elements.usuario.focus();
}
