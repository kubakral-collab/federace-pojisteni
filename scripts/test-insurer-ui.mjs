import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const periodModule = { exports: {} };
vm.runInNewContext(ts.transpile(readFileSync(new URL("../src/ui/insurerPeriod.ts", import.meta.url), "utf8"), {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
}), { exports: periodModule.exports });
const { insurerPeriodEnd, pragueDate } = periodModule.exports;
const tree = ts.createSourceFile("App.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function find(predicate, node = tree) {
  if (predicate(node)) return node;
  return ts.forEachChild(node, child => find(predicate, child));
}
function run(text, state) {
  const js = ts.transpile(text, { target: ts.ScriptTarget.ES2022 });
  return vm.runInNewContext(js, state);
}
function call(name, state) {
  const node = find(n => ts.isFunctionDeclaration(n) && n.name?.text === name);
  assert.ok(node, name);
  return run(`${node.getText(tree)}; ${name}();`, state);
}
function context() {
  const calls = [];
  const state = {
    insurerFromDate: "2026-04-01",
    insurerOverview: { members: [{ rowId: 3 }, { rowId: 4 }] },
    setInsurerOverview(value) { state.insurerOverview = value; },
    setInsurerFromDate(value) { state.insurerFromDate = value; },
    setInsurerLoading() {}, setError() {}, setNotice() {},
    async invoke(command, args) { calls.push({ command, args }); return state.insurerOverview; },
  };
  return { state, calls };
}

test("changing the start date invalidates the displayed rows and export", () => {
  const input = find(n => ts.isJsxSelfClosingElement(n) && n.tagName.getText(tree) === "input"
    && n.attributes.properties.some(p => ts.isJsxAttribute(p) && p.name.getText(tree) === "value"
      && p.initializer?.getText(tree) === "{insurerFromDate}"));
  const handler = input.attributes.properties.find(p => p.name?.getText(tree) === "onChange");
  const { state } = context();
  state.event = { target: { value: "2026-05-15" } };
  run(`(${handler.initializer.expression.getText(tree)})(event);`, state);
  assert.equal(state.insurerFromDate, "2026-05-15");
  assert.equal(state.insurerOverview, null);
});

test("overview sends the exact selected calendar date", async () => {
  const { state, calls } = context();
  await call("loadInsurerOverview", state);
  assert.equal(calls[0].command, "get_insurer_overview");
  assert.equal(calls[0].args.fromDate, "2026-04-01");
});

test("failed reload does not leave stale exportable data", async () => {
  const { state } = context();
  state.invoke = async () => { throw new Error("test failure"); };
  await call("loadInsurerOverview", state);
  assert.equal(state.insurerOverview, null);
});

test("PDF sends the same date and exact visible record IDs", async () => {
  const { state, calls } = context();
  await call("exportInsurerOverviewPdf", state);
  assert.equal(calls[0].command, "export_insurer_overview_pdf");
  assert.equal(calls[0].args.fromDate, "2026-04-01");
  assert.deepEqual(Array.from(calls[0].args.expectedRowIds), [3, 4]);
  state.insurerOverview = null;
  await call("exportInsurerOverviewPdf", state);
  assert.equal(calls.length, 1);
});

test("claims list omits only the type column; detail and form retain description", () => {
  const start = source.indexOf('{visibleClaims.map');
  const listStart = source.lastIndexOf('<div className="claims-table">', start);
  const end = source.indexOf('</tbody></table></div>', start);
  const list = source.slice(listStart, end);
  const headers = [...list.matchAll(/<th>(.*?)<\/th>/g)].map(match => match[1]);
  assert.deepEqual(headers, ["Číslo události", "Člen", "Evidenční číslo", "Kód OC", "Datum vzniku", "Datum nahlášení", "Stav", "Požadovaná částka", "Vyplacená částka", "Poslední změna", "Akce"]);
  assert.ok(!list.includes("display(claim.description)"));
  assert.ok(list.includes('colSpan={11}'));
  assert.ok(source.slice(end).includes("display(claim.description)"));
  assert.ok(source.includes('value={claimForm.description}'));
  assert.ok(list.includes("editAgendaClaim(claim)"));
});

test("operational insurer period ends today or at the earlier year end", () => {
  const input = find(n => ts.isJsxSelfClosingElement(n) && n.tagName.getText(tree) === "input"
    && n.attributes.properties.some(p => p.name?.getText(tree) === "value"
      && p.initializer?.getText(tree) === "{reportFilter.dateFrom}"));
  const handler = input.attributes.properties.find(p => p.name?.getText(tree) === "onChange");
  const endInput = find(n => ts.isJsxSelfClosingElement(n) && n.tagName.getText(tree) === "input"
    && n.attributes.properties.some(p => p.name?.getText(tree) === "value"
      && p.initializer?.getText(tree).includes("reportFilter.dateTo")));
  for (const date of ["2026-01-01", "2026-04-01", "2026-10-01", "2025-04-01", "2026-12-19"]) {
    const expectedEnd = date === "2026-12-19" ? "" : date.startsWith("2025") ? "2025-12-31" : "2026-12-18";
    const state = {
      reportFilter: { kind: "insurer", year: 2099, dateFrom: "", dateTo: "2028-06-30" },
      insurerPeriodEnd: from => insurerPeriodEnd(from, new Date("2026-12-18T12:00:00Z")),
      operationalReport: {}, event: { target: { value: date } },
      setReportFilter(value) { state.reportFilter = value; },
      setOperationalReport(value) { state.operationalReport = value; },
    };
    run(`(${handler.initializer.expression.getText(tree)})(event);`, state);
    assert.equal(state.reportFilter.dateFrom, date);
    assert.equal(state.reportFilter.dateTo, expectedEnd);
    assert.equal(state.reportFilter.year, Number(date.slice(0, 4)));
    assert.equal(state.operationalReport, null);
    const prop = name => endInput.attributes.properties.find(p => p.name?.getText(tree) === name).initializer.expression.getText(tree);
    assert.equal(run(prop("value"), state), expectedEnd);
    assert.equal(run(prop("disabled"), state), true);
    state.reportFilter.kind = "oc";
    assert.equal(run(prop("disabled"), state), false);
  }
});


test("Prague calendar date handles winter, summer and year boundaries", () => {
  for (const [instant, day] of [
    ["2026-12-17T22:59:59Z", "2026-12-17"], ["2026-12-17T23:00:00Z", "2026-12-18"],
    ["2026-06-17T21:59:59Z", "2026-06-17"], ["2026-06-17T22:00:00Z", "2026-06-18"],
    ["2026-12-31T23:00:00Z", "2027-01-01"],
  ]) assert.equal(pragueDate(new Date(instant)), day);
});
