import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import ts from "typescript";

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

test("services, stores, IPC and common components never import page implementations or page types", () => {
  for (const folder of ["src/services", "src/stores", "src/ipc", "src/components/common", "src/features"]) {
    for (const file of [...files(folder, ".ts"), ...files(folder, ".tsx")]) {
      for (const declaration of imports(file)) {
        const id = declaration.moduleSpecifier.text;
        const resolved = id.startsWith("@/") ? `src/${id.slice(2)}` : id.startsWith(".") ? path.posix.normalize(path.posix.join(path.posix.dirname(file), id)) : id;
        assert.ok(!resolved.startsWith("src/views/"), `${file} depends on page ${id}`);
      }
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

test("maintained documentation and migrated host references have no missing local file links", () => {
  const documents = ["README.md", "CONTRIBUTING.md", "docs/README.md", "docs/engineering/ARCHITECTURE.md", "plugins/README.md",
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
