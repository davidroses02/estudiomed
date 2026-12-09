// Tests de metrics.js. Son OPCIONALES: necesitan Node.js instalado.
// Para ejecutarlos, desde la carpeta estudiomed:
//     node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { puntuar, estadoPreguntas, racha, resumenBloque, resumenGlobal, diaLocal } from "../js/metrics.js";

// Ayudante: crea un item de test
const it = (qid, eleccion, correcta = 2, extra = {}) =>
  ({ bloque: "b", qid, parte: "apuntes", tema: "T1", eleccion, correcta, ...extra });
// Ayudante: crea un test con fecha local "AAAA-MM-DD" a las 12:00
const t = (dia, items) => ({ id: dia, bloques: ["b"], fecha: new Date(dia + "T12:00:00").toISOString(), items });

test("puntuar: acierto ignora blancos y la neta resta 1/3 por fallo", () => {
  const r = puntuar([it("1", 2), it("2", 2), it("3", 1), it("4", null)]);
  assert.equal(r.ok, 2); assert.equal(r.bad, 1); assert.equal(r.blank, 1);
  assert.ok(Math.abs(r.acierto - 66.666) < 0.01);              // 2 de 3 respondidas
  assert.ok(Math.abs(r.neta - ((2 - 1 / 3) / 4) * 100) < 1e-9); // sobre 4
});

test("puntuar: sin items devuelve null, no NaN", () => {
  const r = puntuar([]);
  assert.equal(r.acierto, null); assert.equal(r.neta, null);
});

test("estadoPreguntas: manda la última respuesta, los blancos no cuentan", () => {
  const e = estadoPreguntas([t("2026-12-01", [it("1", 1), it("2", null)]), t("2026-12-02", [it("1", 2)])]);
  assert.equal(e.get("b/1").ultima, "ok");
  assert.equal(e.get("b/1").veces, 2);
  assert.equal(e.has("b/2"), false);
});

test("racha: cuenta desde ayer si hoy aún no hay test, y guarda el récord", () => {
  const tests = ["2026-11-20", "2026-11-21", "2026-11-22", "2026-11-23", "2026-12-07", "2026-12-08"].map((d) => t(d, []));
  const r = racha(tests, new Date("2026-12-09T10:00:00"));
  assert.equal(r.actual, 2);
  assert.equal(r.record, 4);
  assert.equal(racha(tests, new Date("2026-12-11T10:00:00")).actual, 0);
});

test("diaLocal usa la fecha local", () => {
  assert.equal(diaLocal(new Date(2026, 0, 5, 0, 30)), "2026-01-05");
});

test("resumenBloque: % hecho por parte y temas de peor a mejor", () => {
  const preguntas = [
    { bloque: "b", id: "1", parte: "apuntes", tema: "A" },
    { bloque: "b", id: "2", parte: "apuntes", tema: "B" },
    { bloque: "b", id: "3", parte: "examenes", tema: "A" },
    { bloque: "b", id: "4", parte: "examenes", tema: "B" },
  ];
  const tests = [t("2026-12-09", [it("1", 2, 2, { tema: "A" }), it("2", 1, 2, { tema: "B" }), it("3", null, 2, { parte: "examenes" })])];
  const r = resumenBloque(preguntas, tests);
  assert.equal(r.hechas, 2);
  assert.equal(r.pct, 50);
  assert.equal(r.porParte.apuntes.pct, 100);
  assert.equal(r.porParte.examenes.hechas, 0);
  assert.deepEqual(r.porTema.map((x) => x.clave), ["B", "A"]);
});

test("resumenGlobal: falladas y bloques empezados", () => {
  const bloques = [
    { id: "b", preguntas: [{ bloque: "b", id: "1", parte: "apuntes" }, { bloque: "b", id: "2", parte: "apuntes" }] },
    { id: "c", preguntas: [{ bloque: "c", id: "9", parte: "apuntes" }] },
  ];
  const g = resumenGlobal(bloques, [t("2026-12-09", [it("1", 1), it("2", 2)])], new Date("2026-12-09T20:00:00"));
  assert.deepEqual(g.falladas, ["b/1"]);
  assert.equal(g.respondidas, 2);
  assert.equal(g.totalEmpezados, 2);  // el bloque "c" no está empezado
  assert.equal(g.racha.actual, 1);
  assert.equal(g.ultimoBloque, "b");
});
