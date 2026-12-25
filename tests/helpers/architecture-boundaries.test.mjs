import assert from "node:assert/strict";
import test from "node:test";
import { runtimeBudget, moduleReferences } from "./architecture-boundaries.mjs";

test("runtime budgets ignore comments/types/imports but catch implementation growth", () => {
  const source = "export function View() { return <div />; }";
  const original = runtimeBudget(source);
  assert.deepEqual(runtimeBudget(`// explanation\nimport type { X } from './model';\ninterface Props { x: X }\n${source}`), original);
  assert.ok(runtimeBudget("export function View() { const extra = 1; return <div>{extra}</div>; }").nodes > original.nodes);
  assert.ok(runtimeBudget(`${source}\nfunction AnotherFeature() { return 1; }`).nodes > original.nodes);
});

test("dependency references distinguish runtime, inline types, type re-exports and side effects", () => {
  assert.deepEqual(moduleReferences("fixture.ts", `
    import type { A } from './a';
    import { type B } from './b';
    import { type C, run } from './c';
    import './effect';
    export type { D } from './d';
    export * from './barrel';
  `), [
    { id: "./a", typeOnly: true }, { id: "./b", typeOnly: true }, { id: "./c", typeOnly: false },
    { id: "./effect", typeOnly: false }, { id: "./d", typeOnly: true }, { id: "./barrel", typeOnly: false },
  ]);
});
