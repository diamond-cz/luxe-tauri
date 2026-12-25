import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import ts from "typescript";
import { moduleReferences, runtimeReferences, dependencyCycles, runtimeBudget } from "../helpers/architecture-boundaries.mjs";
import { ledgerHeadings } from "../../scripts/index-lessons.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
function files(relative, extension) {
  return readdirSync(path.join(root, relative), { withFileTypes: true }).flatMap(entry => {
    if (entry.isSymbolicLink()) return [];
    const name = `${relative}/${entry.name}`;
    return entry.isDirectory() ? files(name, extension) : name.endsWith(extension) ? [name] : [];
  });
}
function imports(file) {
  const source = ts.createSourceFile(file, readFileSync(path.join(root, file), "utf8"), ts.ScriptTarget.Latest, true);
  return source.statements.filter(ts.isImportDeclaration);
}

test("services, stores, IPC and shared components never import or re-export page implementations or types", () => {
  for (const folder of ["src/services", "src/stores", "src/ipc", "src/components", "src/features"]) {
    for (const file of [...files(folder, ".ts"), ...files(folder, ".tsx")]) {
      for (const { id } of moduleReferences(file, readFileSync(path.join(root, file), "utf8"))) {
        const resolved = id.startsWith("@/") ? `src/${id.slice(2)}` : id.startsWith(".") ? path.posix.normalize(path.posix.join(path.posix.dirname(file), id)) : id;
        assert.ok(!resolved.startsWith("src/views/"), `${file} depends on page ${id}`);
      }
    }
  }
});

test("IPC never imports or re-exports service orchestration", () => {
  for (const file of files("src/ipc", ".ts")) {
    for (const { id } of moduleReferences(file, readFileSync(path.join(root, file), "utf8"))) {
      const resolved = id.startsWith("@/") ? `src/${id.slice(2)}` : path.posix.normalize(path.posix.join(path.posix.dirname(file), id));
      assert.ok(!resolved.startsWith("src/services/"), `${file} depends on service ${id}`);
    }
  }
});

test("native lifecycle commands have one guarded application caller, never UI or re-export shortcuts", () => {
  const commands = ["hideMainWindowCommand", "quitAppCommand", "restartAppCommand"];
  for (const file of [...files("src", ".ts"), ...files("src", ".tsx")]) {
    const source = ts.createSourceFile(file, readFileSync(path.join(root, file), "utf8"), ts.ScriptTarget.Latest, true);
    for (const node of source.statements) {
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
        const id = node.moduleSpecifier?.text;
        const resolved = id?.startsWith("@/") ? `src/${id.slice(2)}` : id?.startsWith(".") ? path.posix.normalize(path.posix.join(path.posix.dirname(file), id)) : id;
        if (resolved !== "src/ipc/shell") continue;
        const named = ts.isImportDeclaration(node) ? node.importClause?.namedBindings : node.exportClause;
        // Namespace imports / export * could bypass the named-command check.
        assert.ok(named && (ts.isNamedImports(named) || ts.isNamedExports(named)), `${file}: shell imports must be explicit`);
        if (named.elements.some(item => commands.includes((item.propertyName ?? item.name).text))) {
          assert.equal(file, "src/services/appLifecycle.ts", `${file}: use the guarded lifecycle service`);
          assert.ok(ts.isImportDeclaration(node), "do not re-export unguarded lifecycle commands");
        }
      }
    }
  }
});

test("shared ImagePane contracts have no runtime dependencies or component-owned definitions", () => {
  const folder = "src/views/mtk/isp6s/ImagePane";
  const contracts = readFileSync(path.join(root, folder, "contracts.ts"), "utf8");
  assert.equal(ts.transpileModule(contracts, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText.trim(), "export {};");
  const names = new Set(["SourceEditorBinding", "PreviewMode", "ChartSourceJumpDetails", "SourceOverride", "ChartPreviewTarget"]);
  for (const file of [...files("src/views", ".ts"), ...files("src/views", ".tsx")]) {
    if (file === `${folder}/contracts.ts`) continue;
    const source = ts.createSourceFile(file, readFileSync(path.join(root, file), "utf8"), ts.ScriptTarget.Latest, true);
    for (const node of source.statements) {
      if ((ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && names.has(node.name.text)) {
        assert.fail(`${file}: ${node.name.text} belongs to ImagePane/contracts.ts`);
      }
      if (!ts.isImportDeclaration(node) || !node.importClause?.namedBindings || !ts.isNamedImports(node.importClause.namedBindings)) continue;
      if (node.importClause.namedBindings.elements.some(item => names.has((item.propertyName ?? item.name).text))) {
        const id = node.moduleSpecifier.text;
        const resolved = id.startsWith("@/") ? `src/${id.slice(2)}` : path.posix.normalize(path.posix.join(path.posix.dirname(file), id));
        assert.equal(resolved, `${folder}/contracts`, `${file}: import contracts directly, not from a view or renderer`);
      }
    }
  }
});

test("legacy view implementations cannot grow without an explicit boundary review", () => {
  const budgets = JSON.parse(readFileSync(path.join(root, "tests/fixtures/legacy-view-budgets.json"), "utf8"));
  for (const [file, cap] of Object.entries(budgets)) {
    const actual = runtimeBudget(readFileSync(path.join(root, file), "utf8"));
    assert.ok(actual.nodes <= cap.nodes, `${file}: ${actual.nodes} runtime AST nodes exceed ${cap.nodes}; extract a cohesive module, not a larger budget`);
    for (const [name, nodes] of Object.entries(cap.functions)) {
      assert.ok(actual.functions[name] <= nodes, `${file}#${name}: implementation grew beyond ${nodes} nodes`);
    }
  }
});

test("AE calculations have no runtime imports and the model contains only type imports", () => {
  for (const file of ["src/features/mtk/isp6s/ae/model.ts", "src/features/mtk/isp6s/ae/targetCalculations.ts"]) {
    for (const declaration of imports(file)) {
      assert.equal(declaration.importClause?.isTypeOnly, true, `${file} gained a runtime dependency`);
    }
  }
});

test("NS Probability numerical projection depends only on the existing AE domain boundary", () => {
  const file = "src/features/mtk/isp6s/ae/nsProbabilityProjection.ts";
  for (const declaration of imports(file)) {
    assert.ok(["./model", "./targetCalculations"].includes(declaration.moduleSpecifier.text), `${file} gained a non-domain dependency`);
  }
});

test("local frontend runtime imports, re-exports and literal lazy imports stay acyclic after TS type erasure", () => {
  const configuration = ts.readConfigFile(path.join(root, "tsconfig.json"), ts.sys.readFile);
  assert.equal(configuration.error, undefined);
  const parsed = ts.parseJsonConfigFileContent(configuration.config, ts.sys, root);
  assert.equal(parsed.errors.length, 0);
  const cache = ts.createModuleResolutionCache(root, name => name, parsed.options);
  const graph = new Map([...files("src", ".ts"), ...files("src", ".tsx")].map(file => [file, []]));
  for (const [file, targets] of graph) {
    for (const { id } of runtimeReferences(file, readFileSync(path.join(root, file), "utf8"))) {
      const resolved = ts.resolveModuleName(id, path.join(root, file), parsed.options, ts.sys, cache).resolvedModule;
      if (!resolved) continue; // Assets/external or computed imports are not local TS graph nodes.
      const target = path.relative(root, resolved.resolvedFileName).replaceAll("\\", "/");
      if (graph.has(target)) targets.push(target);
    }
  }
  assert.deepEqual(dependencyCycles(graph), [], "extract a leaf or shared contract instead of adding a runtime cycle");
});

test("chart-local shared UI never reads card/controller implementations or owns services, stores or IPC", () => {
  for (const file of [...files("src/views/mtk/isp6s/ImagePane/chart", ".ts"), ...files("src/views/mtk/isp6s/ImagePane/chart", ".tsx")]) {
    for (const { id } of runtimeReferences(file, readFileSync(path.join(root, file), "utf8"))) {
      assert.doesNotMatch(id, /(?:NsProbabilityCard|ChartMapMode|useNsProbabilityController|@\/(?:services|stores|ipc)\/)/, `${file}: ${id}`);
    }
  }
  const styles = "src/views/mtk/isp6s/ImagePane/chart/styles.ts";
  assert.deepEqual(runtimeReferences(styles, readFileSync(path.join(root, styles), "utf8")), []);
  for (const declaration of imports("src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx")) {
    if (declaration.moduleSpecifier.text !== "./NsProbabilityCard") continue;
    assert.deepEqual(declaration.importClause.namedBindings.elements.map(node => node.name.text), ["NsProbabilityCard"], "consume shared UI directly, not through a card barrel");
  }
});

test("maintained documentation and migrated host references have no missing local file links", () => {
  const documents = ["README.md", "CONTRIBUTING.md", "docs/README.md", "docs/engineering/ARCHITECTURE.md", "plugins/README.md",
    "docs/engineering/MAINTENANCE.md", "docs/engineering/LESSONS_INDEX.md", "docs/engineering/TOOLCHAIN.md",
    ...files("docs/integrations/hiviewer", ".md")];
  for (const file of documents) {
    const text = readFileSync(path.join(root, file), "utf8");
    for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      const target = match[1].split("#")[0];
      if (!target || /^[a-z]+:/i.test(target)) continue;
      assert.ok(existsSync(path.resolve(root, path.dirname(file), target)), `${file}: missing ${target}`);
    }
  }
});

test("architecture and maintenance navigation point at existing local heading fragments", () => {
  for (const file of ["docs/engineering/ARCHITECTURE.md", "docs/engineering/MAINTENANCE.md", "plugins/README.md"]) {
    const source = readFileSync(path.join(root, file), "utf8");
    for (const match of source.matchAll(/\[[^\]]*\]\(([^)]+)#([^)]+)\)|\[[^\]]*\]\(#([^)]+)\)/g)) {
      const target = match[1] ? path.resolve(root, path.dirname(file), match[1]) : path.join(root, file);
      const fragment = match[2] ?? match[3];
      const anchors = new Set(ledgerHeadings(readFileSync(target, "utf8")).map(item => item.slug));
      assert.ok(anchors.has(fragment), `${file}: missing fragment ${fragment}`);
    }
  }
});
