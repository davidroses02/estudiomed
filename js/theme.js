// =====================================================================
// theme.js — modo claro / oscuro
// ---------------------------------------------------------------------
// Este fichero se carga en el <head>, SIN "type=module" y antes de que
// se pinte nada, para que la página nazca ya con el tema correcto (si
// no, verías un parpadeo blanco antes de pasar a oscuro).
//
// 1) Al cargar: usa lo que Isa eligió la última vez. Si nunca eligió,
//    sigue al sistema (móvil u ordenador en modo oscuro → web oscura).
// 2) Cualquier botón con la clase .theme-btn alterna el tema. Usamos
//    "delegación de eventos": un único listener en document que mira si
//    el clic fue en un .theme-btn. Así funciona también con los botones
//    que las vistas crean después.
// =====================================================================
(function () {
  var KEY = "em-theme";
  var root = document.documentElement;

  // localStorage puede fallar (modo privado de algunos navegadores):
  // por eso va siempre dentro de try/catch.
  function leer() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function guardar(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }

  function aplicar(tema) {
    root.setAttribute("data-theme", tema);
    etiquetar();
  }

  // Actualiza el texto accesible de todos los botones de tema.
  function etiquetar() {
    var oscuro = root.getAttribute("data-theme") === "dark";
    var texto = oscuro ? "Cambiar a modo claro" : "Cambiar a modo oscuro";
    document.querySelectorAll(".theme-btn").forEach(function (b) {
      b.setAttribute("aria-label", texto);
      b.title = texto;
      b.setAttribute("aria-pressed", String(oscuro));
    });
  }

  var sistema = window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  aplicar(leer() || sistema);

  document.addEventListener("click", function (e) {
    if (!e.target.closest(".theme-btn")) return;
    var nuevo = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    aplicar(nuevo);
    guardar(nuevo);
  });

  // Lo exponemos para que app.js pueda re-etiquetar tras pintar una vista.
  window.emTema = { etiquetar: etiquetar };
})();
