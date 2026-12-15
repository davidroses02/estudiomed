// Tests del calendario de repaso (fsrs.js), de la fusión entre
// dispositivos (merge.js) y de los cálculos de estudio (estudio.js).
//     node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { repasar, opciones, recuerdo, estadosTarjetas, notaDeTest, tocaHoy, prevision } from "../js/fsrs.js";
import { fusionar, iguales } from "../js/merge.js";
import { normalizar } from "../js/store.js";
import { dominioPorTema, matrizSeguridad, estrategiaMIR, cuadernoErrores, testMixto, pendientesHoy } from "../js/estudio.js";

const DIA = 86400000;
const t0 = new Date("2026-12-01T10:00:00").getTime();

test("fsrs: a los s días el recuerdo es del 90 %", () => {
  assert.ok(Math.abs(recuerdo(10, 10) - 0.9) < 1e-9);
  assert.ok(recuerdo(30, 10) < 0.9);
});

test("fsrs: los intervalos crecen con la nota y Difícil ≤ Bien < Fácil", () => {
  const o = opciones(null, t0);
  assert.equal(o[1].dias, 0);
  assert.ok(o[2].dias <= o[3].dias && o[3].dias < o[4].dias, JSON.stringify(o));
  const c = repasar(null, 3, t0);
  const o2 = opciones(c, c.vence);
  assert.ok(o2[2].dias <= o2[3].dias && o2[3].dias < o2[4].dias);
  assert.ok(o2[3].dias > 3, "tras un «Bien» a tiempo, el siguiente intervalo es mayor");
});

test("fsrs: «Otra vez» vuelve en 10 minutos y baja la estabilidad", () => {
  const c = repasar(repasar(null, 3, t0), 3, t0 + 3 * DIA);
  const f = repasar(c, 1, t0 + 20 * DIA);
  assert.equal(f.vence, t0 + 20 * DIA + 10 * 60000);
  assert.ok(f.s < c.s);
  assert.equal(f.olvidos, 1);
});

test("fsrs: nota de test según acierto y seguridad", () => {
  assert.equal(notaDeTest({ eleccion: 2, correcta: 1 }), 1);
  assert.equal(notaDeTest({ eleccion: null, correcta: 1 }), 1);
  assert.equal(notaDeTest({ eleccion: 1, correcta: 1, seguridad: "nidea" }), 1);
  assert.equal(notaDeTest({ eleccion: 1, correcta: 1, seguridad: "duda" }), 2);
  assert.equal(notaDeTest({ eleccion: 1, correcta: 1 }), 3);
});

test("fsrs: tests y flashcards alimentan el mismo calendario", () => {
  const progreso = normalizar({ version: 1,
    tests: [{ id: "a", fecha: new Date(t0).toISOString(), items: [
      { bloque: "b", qid: "1", eleccion: 2, correcta: 1 }, { bloque: "b", qid: "2", eleccion: 1, correcta: 1 }] }],
    repasos: [{ id: "r", k: "b/1", f: new Date(t0 + 60000 * 15).toISOString(), g: 3 }] });
  const e = estadosTarjetas(progreso);
  assert.equal(e.size, 2);
  assert.equal(e.get("b/1").repasos, 2);
  assert.ok(tocaHoy(e.get("b/1"), t0) === false || e.get("b/1").vence > t0);
  const cuenta = prevision(e, t0, 7);
  assert.equal(cuenta.reduce((a, b) => a + b, 0), 2);
});

test("merge: une tests y repasos sin repetir, y respeta los borrados", () => {
  const a = normalizar({ version: 1, tests: [{ id: "t1", fecha: "2026-12-01", items: [] }],
    reportes: [{ id: "r1" }, { id: "r2" }], borrados: { r2: "2026-12-03" } });
  const b = normalizar({ version: 1, tests: [{ id: "t1", fecha: "2026-12-01", items: [] }, { id: "t2", fecha: "2026-12-02", items: [] }],
    reportes: [{ id: "r2" }, { id: "r3" }], repasos: [{ id: "x", k: "b/1", f: "2026-12-02", g: 3 }] });
  const m = fusionar(a, b);
  assert.deepEqual(m.tests.map((t) => t.id), ["t1", "t2"]);
  assert.deepEqual(m.reportes.map((r) => r.id).sort(), ["r1", "r3"]);
  assert.equal(m.repasos.length, 1);
  assert.ok(iguales(fusionar(m, a), m), "fusionar dos veces no cambia nada");
});

test("merge: el orden de las claves no cuenta como cambio", () => {
  const a = { version: 1, tests: [{ id: "t", fecha: "x", items: [{ qid: "1", bloque: "b" }] }] };
  const b = { tests: [{ items: [{ bloque: "b", qid: "1" }], fecha: "x", id: "t" }], version: 1 };
  assert.ok(iguales(a, b));
});

test("merge: en notas y marcadas gana lo más reciente", () => {
  const a = normalizar({ version: 1, notas: { "b/1": { texto: "vieja", f: "2026-12-01" } }, marcadas: { "b/1": { on: true, f: "2026-12-05" } } });
  const b = normalizar({ version: 1, notas: { "b/1": { texto: "nueva", f: "2026-12-02" } }, marcadas: { "b/1": { on: false, f: "2026-12-04" } } });
  const m = fusionar(a, b);
  assert.equal(m.notas["b/1"].texto, "nueva");
  assert.equal(m.marcadas["b/1"].on, true);
});

test("estudio: dominado exige recordar mucho Y haber visto el 60 % del tema", () => {
  const pregs = Array.from({ length: 10 }, (_, i) => ({ bloque: "b", id: String(i), tema: "T" }));
  const estados = new Map([["b/0", repasar(null, 4, t0)]]);
  const [t] = dominioPorTema(pregs, estados, t0 + DIA);
  assert.equal(t.vistas, 1);
  assert.ok(t.recuerdo > 85);
  assert.equal(t.nivel, "camino");
});

test("estudio: matriz de seguridad y puntos esperados en el MIR", () => {
  const items = [
    { eleccion: 1, correcta: 1, seguridad: "se" }, { eleccion: 2, correcta: 1, seguridad: "se" },
    { eleccion: 1, correcta: 1, seguridad: "duda" }, { eleccion: 2, correcta: 1, seguridad: "duda" },
    { eleccion: 1, correcta: 1 }, { eleccion: null, correcta: 1, seguridad: "nidea" }];
  assert.deepEqual(matrizSeguridad(items), { dominado: 1, suerte: 1, errorSeguro: 1, aprender: 1, total: 4 });
  const duda = estrategiaMIR(items).find((s) => s.id === "duda");
  assert.equal(duda.acierto, 50);
  assert.ok(Math.abs(duda.puntos - 1 / 3) < 1e-9);
});

test("estudio: cuaderno de errores con fallos, marcadas y notas", () => {
  const p = normalizar({ version: 1, tests: [
    { id: "a", fecha: "2026-12-01T10:00:00Z", items: [{ bloque: "b", qid: "1", eleccion: 2, correcta: 1, seguridad: "se" },
      { bloque: "b", qid: "2", eleccion: 2, correcta: 1 }] },
    { id: "c", fecha: "2026-12-02T10:00:00Z", items: [{ bloque: "b", qid: "2", eleccion: 1, correcta: 1 }] }],
    marcadas: { "b/3": { on: true, f: "2026-12-03" } }, notas: { "b/2": { texto: "ojo", f: "2026-12-04" } } });
  const c = cuadernoErrores(p, new Set(["b/1", "b/2", "b/3"]));
  const k = Object.fromEntries(c.map((e) => [e.k, e]));
  assert.equal(k["b/1"].errorSeguro, true);
  assert.equal(k["b/2"].fallada, false);
  assert.equal(k["b/2"].nota, "ojo");
  assert.equal(k["b/3"].marcada, true);
});

test("estudio: test mixto y pendientes de hoy", () => {
  const pregs = Array.from({ length: 40 }, (_, i) => ({ bloque: i < 20 ? "a" : "c", id: String(i), tema: `T${i % 4}` }));
  const estados = new Map(pregs.slice(0, 10).map((p) => [`${p.bloque}/${p.id}`, repasar(null, 1, t0)]));
  const lista = testMixto([{ id: "a", preguntas: pregs.slice(0, 20) }, { id: "c", preguntas: pregs.slice(20) }], estados, t0, 12, () => 0.3);
  assert.equal(lista.length, 12);
  assert.equal(new Set(lista.map((p) => p.qid)).size, 12);
  const pend = pendientesHoy(estados, new Set(pregs.map((p) => `${p.bloque}/${p.id}`)), t0 + 3600000);
  assert.equal(pend.length, 10);
});
