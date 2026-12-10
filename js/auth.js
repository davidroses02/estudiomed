// =====================================================================
// auth.js — login "de cortesía"
// ---------------------------------------------------------------------
// Guarda en localStorage quién ha entrado. La sesión dura hasta que se
// pulsa "Salir" (no caduca), que es lo cómodo para una web personal.
// =====================================================================
import { USUARIOS } from "./config.js";

const CLAVE_SESION = "em-sesion";

/** Comprueba usuario y contraseña. Devuelve true si son correctos. */
export function entrar(usuario, clave) {
  // trim + toLowerCase: "Isa " y "isa" cuentan como el mismo usuario
  const id = String(usuario).trim().toLowerCase();
  const cuenta = USUARIOS[id];
  if (!cuenta || cuenta.clave !== clave) return false;
  try {
    localStorage.setItem(CLAVE_SESION, JSON.stringify({ usuario: id, desde: new Date().toISOString() }));
  } catch (e) {
    // Si el navegador no deja guardar, la sesión solo dura esta visita.
    sesionEnMemoria = id;
  }
  return true;
}

let sesionEnMemoria = null;

/** Devuelve { id, nombre, avatar } del usuario con sesión, o null. */
export function usuarioActual() {
  let id = sesionEnMemoria;
  try {
    const guardada = JSON.parse(localStorage.getItem(CLAVE_SESION) || "null");
    if (guardada) id = guardada.usuario;
  } catch (e) { /* JSON roto o sin acceso: sin sesión */ }
  if (!id || !USUARIOS[id]) return null;
  return { id, nombre: USUARIOS[id].nombre, avatar: USUARIOS[id].avatar || null };
}

export function salir() {
  sesionEnMemoria = null;
  try { localStorage.removeItem(CLAVE_SESION); } catch (e) {}
}
