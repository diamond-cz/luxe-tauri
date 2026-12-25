import ts from "typescript";

/** Formatting/comments/types/import lists do not consume the legacy implementation budget. */
export function runtimeBudget(source) {
  const runtime = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.Preserve,
  } }).outputText;
  const ast = ts.createSourceFile("view.tsx", runtime, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const count = node => {
    let size = 1;
    ts.forEachChild(node, child => { size += count(child); });
    return size;
  };
  const body = ast.statements.filter(node => !ts.isImportDeclaration(node) && !ts.isExportDeclaration(node));
  return {
    nodes: body.reduce((total, node) => total + count(node), 0),
    functions: Object.fromEntries(body.filter(ts.isFunctionDeclaration).map(node => [node.name.text, count(node)])),
  };
}

/** Covers imports and re-exports, including type-only forms; not a bundler resolver. */
export function moduleReferences(file, source) {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  return ast.statements.filter(node => (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier)
    .map(node => ({ id: node.moduleSpecifier.text, typeOnly: ts.isImportDeclaration(node)
      ? Boolean(node.importClause?.isTypeOnly || node.importClause && !node.importClause.name
        && node.importClause.namedBindings && ts.isNamedImports(node.importClause.namedBindings)
        && node.importClause.namedBindings.elements.length > 0
        && node.importClause.namedBindings.elements.every(item => item.isTypeOnly))
      : Boolean(node.isTypeOnly) }));
}
