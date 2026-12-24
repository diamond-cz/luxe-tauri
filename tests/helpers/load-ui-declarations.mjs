import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";

export function loadUiEvent(relative, eventName, globals) {
  const url = new URL(relative, import.meta.url);
  const source = ts.createSourceFile(url.pathname, readFileSync(url, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let event;
  const visit = node => {
    if (ts.isJsxAttribute(node) && node.name.getText(source) === eventName) event ??= node.initializer.expression;
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (!event) throw Error(`Missing real UI event ${eventName}`);
  const code = ts.transpileModule(`return (${event.getText(source)});`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(...Object.keys(globals), code)(...Object.values(globals));
}

export function loadUiCallback(relative, name, globals, ownerName) {
  const url = new URL(relative, import.meta.url);
  const source = ts.createSourceFile(url.pathname, readFileSync(url, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const owner = ownerName ? source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === ownerName) : source;
  let callback;
  const visit = node => {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name) callback ??= node.initializer;
    ts.forEachChild(node, visit);
  };
  visit(owner);
  if (!callback) throw Error(`Missing real UI callback ${name}`);
  const code = ts.transpileModule(`return (${callback.getText(source)});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return new Function(...Object.keys(globals), code)(...Object.values(globals));
}

/** Execute selected real UI declarations/dependencies, omitting unrelated native imports. */
export function loadUiDeclarations(relative, names, globals) {
  const url = new URL(relative, import.meta.url);
  const source = ts.createSourceFile(url.pathname, readFileSync(url, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declarations = new Map();
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name) declarations.set(statement.name.text, statement);
    else if (ts.isVariableStatement(statement)) for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name)) declarations.set(declaration.name.text, statement);
    }
  }
  const selected = new Set();
  const include = name => {
    const statement = declarations.get(name);
    if (!statement || selected.has(statement) || Object.hasOwn(globals, name)) return;
    selected.add(statement);
    const visit = node => { if (ts.isIdentifier(node)) include(node.text); ts.forEachChild(node, visit); };
    visit(statement);
  };
  names.forEach(include);
  const code = source.statements.filter(statement => selected.has(statement)).map(statement => statement.getText(source)).join("\n") + `\nmodule.exports = { ${names.join(", ")} };`;
  const output = ts.transpileModule(code, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", ...Object.keys(globals), output)(
    createRequire(url), module, module.exports, ...Object.values(globals));
  return module.exports;
}
