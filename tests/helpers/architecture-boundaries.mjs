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

/** Literal dependency references, including type queries and import(); computed paths are outside this guard. */
export function moduleReferences(file, source) {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const references = [];
  const add = (literal, typeOnly) => {
    if (literal && ts.isStringLiteralLike(literal)) references.push({ id: literal.text, typeOnly: Boolean(typeOnly) });
  };
  const visit = node => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause, bindings = clause?.namedBindings;
      add(node.moduleSpecifier, clause?.isTypeOnly || clause && !clause.name && bindings
        && ts.isNamedImports(bindings) && bindings.elements.length > 0 && bindings.elements.every(item => item.isTypeOnly));
      return;
    }
    if (ts.isExportDeclaration(node)) {
      add(node.moduleSpecifier, node.isTypeOnly || node.exportClause && ts.isNamedExports(node.exportClause)
        && node.exportClause.elements.length > 0 && node.exportClause.elements.every(item => item.isTypeOnly));
      return;
    }
    if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      add(node.moduleReference.expression, node.isTypeOnly);
      return;
    }
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) add(node.argument.literal, true);
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) add(node.arguments[0], false);
    ts.forEachChild(node, visit);
  };
  visit(ast);
  return references;
}

/** Use the same TS erasure as the application so type-only cycles do not become runtime false positives. */
export function runtimeReferences(file, source) {
  if (/\.d\.[cm]?ts$/.test(file)) return []; // Declaration files have no executable module.
  const result = ts.transpileModule(source, { fileName: file, reportDiagnostics: true, compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX,
  } });
  const errors = result.diagnostics?.filter(item => item.category === ts.DiagnosticCategory.Error) ?? [];
  if (errors.length) throw new Error(`${file}: ${errors.map(item => ts.flattenDiagnosticMessageText(item.messageText, "\n")).join("\n")}`);
  return moduleReferences(file, result.outputText);
}

/** Strongly connected components of a supplied local-module graph; includes self-imports. */
export function dependencyCycles(graph) {
  let sequence = 0;
  const ids = new Map(), low = new Map(), stack = [], active = new Set(), cycles = [];
  const visit = file => {
    ids.set(file, sequence); low.set(file, sequence++); stack.push(file); active.add(file);
    for (const target of graph.get(file) ?? []) {
      if (!graph.has(target)) continue;
      if (!ids.has(target)) { visit(target); low.set(file, Math.min(low.get(file), low.get(target))); }
      else if (active.has(target)) low.set(file, Math.min(low.get(file), ids.get(target)));
    }
    if (low.get(file) !== ids.get(file)) return;
    const component = [];
    let target;
    do { target = stack.pop(); active.delete(target); component.push(target); } while (target !== file);
    if (component.length > 1 || graph.get(file)?.includes(file)) cycles.push(component.sort());
  };
  for (const file of graph.keys()) if (!ids.has(file)) visit(file);
  return cycles.sort((left, right) => left[0].localeCompare(right[0]));
}
