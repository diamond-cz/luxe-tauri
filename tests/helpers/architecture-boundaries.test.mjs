import assert from "node:assert/strict";
import test from "node:test";
import { runtimeBudget, moduleReferences, runtimeReferences, dependencyCycles } from "./architecture-boundaries.mjs";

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
    export { type E } from './e';
    type F = import('./f').F;
    const later = () => import('./later');
    import legacy = require('./legacy');
    const computed = (id: string) => import(id);
  `), [
    { id: "./a", typeOnly: true }, { id: "./b", typeOnly: true }, { id: "./c", typeOnly: false },
    { id: "./effect", typeOnly: false }, { id: "./d", typeOnly: true }, { id: "./barrel", typeOnly: false },
    { id: "./e", typeOnly: true }, { id: "./f", typeOnly: true }, { id: "./later", typeOnly: false },
    { id: "./legacy", typeOnly: false },
  ]);
});

test("runtime references follow TS erasure rather than flagging annotation-only imports", () => {
  assert.deepEqual(runtimeReferences("view.ts", `
    import { Model } from './model';
    import type { Another } from './types';
    export { type Result } from './result';
    export type Alias = import('./query').Alias;
    import './side-effect';
    export { run } from './adapter';
    const useModel = (value: Model): Another => value;
    export const load = () => import('./lazy');
  `), [
    { id: "./side-effect", typeOnly: false }, { id: "./adapter", typeOnly: false }, { id: "./lazy", typeOnly: false },
  ]);
  assert.deepEqual(runtimeReferences("env.d.ts", "import type { X } from './x'; declare global { const model: X }"), []);
  assert.deepEqual(runtimeReferences("generic.ts", "export const identity = <T>(value: T): T => value;"), []);
  assert.throws(() => runtimeReferences("broken.ts", "export const = ;"), /broken\.ts/);
});

test("cycle guard catches cross-layer, barrel and self cycles and allows shared leaves and external dependencies", () => {
  const graph = new Map([
    ["service", ["adapter"]], ["adapter", ["barrel"]], ["barrel", ["service"]],
    ["self", ["self"]], ["view-a", ["leaf"]], ["view-b", ["leaf"]], ["leaf", ["external"]],
  ]);
  assert.deepEqual(dependencyCycles(graph), [["adapter", "barrel", "service"], ["self"]]);
  graph.set("barrel", ["leaf"]); graph.set("self", ["leaf"]);
  assert.deepEqual(dependencyCycles(graph), []);
});
