// =====================================================================
// merge.js — juntar el progreso de dos dispositivos
// ---------------------------------------------------------------------
// Si Isa estudia en el móvil sin conexión y luego en el ordenador, cada
// uno tiene cosas que el otro no. fusionar() junta las dos versiones sin
// perder nada:
//   - tests, repasos y reportes: se unen por id (nunca se repiten)
//   - un reporte borrado en un sitio queda borrado en los dos
//   - marcadas, notas y ajustes: gana el cambio más reciente
// Es una función pura: no lee ni escribe nada, por eso tiene tests.
// =====================================================================
import { normalizar } from "./store.js";

function unirPorId(a, b, excluir = {}) {
  const vistos = new Map();
  for (const x of [...a, ...b]) if (x && x.id && !vistos.has(x.id) && !excluir[x.id]) vistos.set(x.id, x);
  return [...vistos.values()];
}

function elMasReciente(a, b) {
  const r = { ...a };
  for (const [k, v] of Object.entries(b)) if (!r[k] || (v?.f || "") > (r[k]?.f || "")) r[k] = v;
  return r;
}

export function fusionar(x, y) {
  const a = normalizar(x), b = normalizar(y);
  const borrados = elMasRecienteFecha(a.borrados, b.borrados);
  return {
    version: a.version,
    tests: unirPorId(a.tests, b.tests).sort((p, q) => String(p.fecha).localeCompare(String(q.fecha))),
    repasos: unirPorId(a.repasos, b.repasos).sort((p, q) => String(p.f).localeCompare(String(q.f))),
    marcadas: elMasReciente(a.marcadas, b.marcadas),
    notas: elMasReciente(a.notas, b.notas),
    reportes: unirPorId(a.reportes, b.reportes, borrados),
    borrados,
    ajustes: (b.ajustes.f || "") > (a.ajustes.f || "") ? b.ajustes : a.ajustes,
  };
}

function elMasRecienteFecha(a, b) {
  const r = { ...a };
  for (const [k, f] of Object.entries(b)) if (!r[k] || f > r[k]) r[k] = f;
  return r;
}

/** ¿Tienen el mismo contenido? (compara la versión fusionada consigo misma) */
export function iguales(x, y) {
  return firma(x) === firma(y);
}

function firma(d) {
  const n = fusionar(d, null);
  n.reportes = [...n.reportes].sort((p, q) => String(p.id).localeCompare(String(q.id)));
  return estable(n);
}

// JSON con las claves siempre en el mismo orden (la base de datos las
// devuelve reordenadas, y {a,b} debe ser igual que {b,a})
function estable(v) {
  if (Array.isArray(v)) return `[${v.map(estable).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${estable(v[k])}`).join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}
