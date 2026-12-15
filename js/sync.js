// =====================================================================
// sync.js — sincronizar el progreso entre dispositivos (Supabase)
// ---------------------------------------------------------------------
// Si js/sync-config.js trae la dirección y la clave publicable de
// Supabase (las escribe GitHub Actions desde los "Secrets" al publicar),
// el progreso de cada usuario se guarda también en la nube:
//
//   - Al entrar, al volver a la pestaña y cada pocos minutos: baja lo de
//     la nube y lo junta con lo local (merge.js).
//   - Después de cada cambio (test, flashcard, nota…): lo sube.
//
// La base de datos NO se puede leer ni escribir directamente: solo con
// dos funciones (em_leer y em_guardar, ver supabase/estudiomed.sql) que
// piden el usuario y su contraseña. Si la web no tiene configuración,
// todo sigue funcionando como antes, solo en este navegador.
//
// Conflictos: cada fila tiene un número de versión. Si dos dispositivos
// suben a la vez, el segundo recibe "conflicto" con lo que hay en la
// nube, lo junta con lo suyo y vuelve a intentarlo. Como fusionar()
// solo suma, nunca se pierde una respuesta.
// =====================================================================
import { USUARIOS } from "./config.js";
import { SYNC } from "./sync-config.js";
import { leerProgreso, escribirProgreso } from "./store.js";
import { fusionar, iguales } from "./merge.js";

const URL_OK = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i;
const config = SYNC && URL_OK.test(SYNC.url || "") && SYNC.clave ? SYNC : null;

export const activada = () => Boolean(config);

// Estado visible en la cabecera
let estado = config ? "pendiente" : "local";   // local | pendiente | sincronizando | ok | sin-conexion | error
let ultimaVez = null;
export const estadoSync = () => ({ estado, ultimaVez });

function cambiarEstado(nuevo) {
  estado = nuevo;
  if (nuevo === "ok") ultimaVez = new Date();
  window.dispatchEvent(new CustomEvent("em:sync", { detail: { estado, ultimaVez } }));
}

const claveVersion = (u) => `em:${u}:sync-version`;
// null = este navegador no ha sincronizado nunca (la nube nos manda todo)
function leerVersion(u) {
  try {
    const v = localStorage.getItem(claveVersion(u));
    return v == null ? null : Number(v);
  } catch (e) { return null; }
}
function guardarVersion(u, v) {
  try { localStorage.setItem(claveVersion(u), String(v)); } catch (e) {}
}

async function rpc(funcion, cuerpo) {
  const r = await fetch(`${config.url}/rest/v1/rpc/${funcion}`, {
    method: "POST",
    headers: { apikey: config.clave, "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
    cache: "no-store",
  });
  if (!r.ok) {
    const error = new Error(`Supabase respondió ${r.status}`);
    error.status = r.status;
    throw error;
  }
  return r.json();
}

// Solo una sincronización a la vez: las siguientes esperan en cola.
let cadena = Promise.resolve();
function enCola(tarea) {
  const p = cadena.then(tarea, tarea);
  cadena = p.catch(() => {});
  return p;
}

/**
 * Baja, junta y sube. Devuelve true si los datos locales han cambiado
 * (llegó algo nuevo de otro dispositivo).
 */
export function sincronizar(usuario) {
  if (!config || !USUARIOS[usuario]) return Promise.resolve(false);
  return enCola(async () => {
    cambiarEstado("sincronizando");
    const credenciales = { p_usuario: usuario, p_clave: USUARIOS[usuario].clave };
    try {
      let version = leerVersion(usuario);
      // 1) ¿Hay algo nuevo en la nube? Si la versión coincide, no baja nada
      //    (datos = null) y nos ahorramos descargar todo el progreso.
      const nube = await rpc("em_leer", { ...credenciales, p_version: version });
      let local = leerProgreso(usuario);
      let combinado = local;
      if (nube.datos) combinado = fusionar(local, nube.datos);
      version = nube.version;

      const cambioLocal = !iguales(combinado, local);
      if (cambioLocal) escribirProgreso(usuario, combinado, false);

      // 2) ¿Tenemos algo que la nube no tiene? Lo subimos.
      const subir = nube.datos ? !iguales(combinado, nube.datos) : hayPendiente(usuario);
      if (subir) {
        for (let intento = 0; intento < 4; intento++) {
          const r = await rpc("em_guardar", { ...credenciales, p_datos: combinado, p_version: version });
          if (!r.conflicto) { version = r.version; break; }
          // Otro dispositivo subió antes: juntamos y reintentamos
          combinado = fusionar(combinado, r.datos);
          version = r.version;
          escribirProgreso(usuario, combinado, false);
        }
      }
      guardarVersion(usuario, version);
      marcarPendiente(usuario, false);
      cambiarEstado("ok");
      return cambioLocal || !iguales(combinado, local);
    } catch (error) {
      console.warn("Sincronización:", error.message);
      cambiarEstado(error.status === 401 || error.status === 403 || error.status === 400 ? "error" : "sin-conexion");
      return false;
    }
  });
}

// "Pendiente de subir": hay cambios locales que aún no están en la nube.
const clavePendiente = (u) => `em:${u}:sync-pendiente`;
function hayPendiente(u) {
  try { return localStorage.getItem(clavePendiente(u)) === "1"; } catch (e) { return false; }
}
function marcarPendiente(u, si) {
  try { si ? localStorage.setItem(clavePendiente(u), "1") : localStorage.removeItem(clavePendiente(u)); } catch (e) {}
}

/**
 * Arranca la sincronización para un usuario. "alCambiar" se llama cuando
 * llegan datos nuevos de otro dispositivo (para repintar la pantalla).
 * Devuelve una función que la para (al salir de la cuenta).
 */
export function arrancar(usuario, alCambiar) {
  if (!config) return () => {};
  let espera = null;
  const subirPronto = (ev) => {
    if (ev.detail?.usuario !== usuario) return;
    marcarPendiente(usuario, true);
    clearTimeout(espera);
    espera = setTimeout(() => sincronizar(usuario), 2500);
  };
  const tirar = async () => { if (await sincronizar(usuario)) alCambiar?.(); };
  const alVolver = () => { if (document.visibilityState === "visible") tirar(); };

  window.addEventListener("em:guardado", subirPronto);
  document.addEventListener("visibilitychange", alVolver);
  window.addEventListener("online", tirar);
  const cadaRato = setInterval(() => { if (document.visibilityState === "visible") tirar(); }, 5 * 60000);
  tirar();

  return () => {
    clearTimeout(espera);
    clearInterval(cadaRato);
    window.removeEventListener("em:guardado", subirPronto);
    document.removeEventListener("visibilitychange", alVolver);
    window.removeEventListener("online", tirar);
  };
}

/** Texto corto para la cabecera. */
export function textoEstado({ estado: e } = estadoSync()) {
  switch (e) {
    case "local": return null;
    case "pendiente":
    case "sincronizando": return "Sincronizando…";
    case "ok": return "Sincronizado";
    case "sin-conexion": return "Sin conexión: se subirá luego";
    default: return "No se pudo sincronizar";
  }
}
