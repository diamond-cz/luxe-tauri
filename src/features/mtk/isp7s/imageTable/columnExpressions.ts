// Pure, bounded expression language. No storage, page, state or platform access.
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_.]*/;
const NUMBER = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/;
// These are the existing post-trim, post-'=' UTF-16 and token budgets.
// Every recursive AST edge consumes a token, so nesting is also bounded by 64.
export const IMAGE_COLUMN_FORMULA_MAX_LENGTH = 256;
export const IMAGE_COLUMN_FORMULA_MAX_TOKENS = 64;
const FUNCTIONS: Record<string, (values: number[]) => number> = {
  abs: ([value]) => Math.abs(value),
  log2: ([value]) => Math.log2(value),
  min: (values) => Math.min(...values),
  max: (values) => Math.max(...values),
};

type NumericNode = { kind: "number"; value: number } | { kind: "field"; key: string }
  | { kind: "unary"; operator: "+" | "-"; value: NumericNode }
  | { kind: "binary"; operator: "+" | "-" | "*" | "/"; left: NumericNode; right: NumericNode }
  | { kind: "call"; name: string; args: NumericNode[] };
type CompositePart = { key: string } | { literal: string } | CompositeSource;
type CompositeSource = { kind: "join" | "list"; parts: CompositePart[] };
export type CompiledImageColumnSource = { kind: "empty" } | { kind: "keyword"; key: string }
  | { kind: "numeric"; ast: NumericNode } | { kind: "composite"; ast: CompositeSource };

export function tokenizeImageColumnFormula(source: string): string[] {
  if (source.length > IMAGE_COLUMN_FORMULA_MAX_LENGTH) throw new Error("formula too long");
  const tokens: string[] = [];
  let offset = 0;
  while (offset < source.length) {
    if (/\s/.test(source[offset])) { offset += 1; continue; }
    const rest = source.slice(offset);
    const token = rest.match(/^"(?:\\.|[^"\\])*"/)?.[0] ?? rest.match(/^“[^”]*”/)?.[0]
      ?? rest.match(NUMBER)?.[0] ?? rest.match(IDENTIFIER)?.[0]
      ?? ("+-*/(),".includes(rest[0]) ? rest[0] : null);
    if (!token || tokens.length >= IMAGE_COLUMN_FORMULA_MAX_TOKENS) throw new Error("invalid formula");
    tokens.push(token);
    offset += token.length;
  }
  return tokens;
}

function stringLiteral(token: string): string | null {
  if (token.startsWith('"')) return JSON.parse(token) as string;
  if (token.startsWith("“")) return token.slice(1, -1);
  return null;
}

function parseCompositeSource(tokens: string[]): CompositeSource | null {
  let position = 0;
  const parseFunction = (): CompositeSource => {
    const functionName = tokens[position++]?.toLowerCase();
    if (functionName !== "join" && functionName !== "list" || tokens[position++] !== "(")
      throw new Error("expected join or list function");
    const parts: CompositePart[] = [];
    while (position < tokens.length && tokens[position] !== ")") {
      const token = tokens[position++];
      const literal = stringLiteral(token);
      if (literal !== null && functionName === "join") parts.push({ literal });
      else if (token && IDENTIFIER.test(token) && !NUMBER.test(token)) {
        if (tokens[position] === "(") {
          position -= 1;
          parts.push(parseFunction());
        } else parts.push({ key: token });
      } else throw new Error(`${functionName} accepts TOML fields${functionName === "join" ? ", quoted text" : ""}, and nested join/list functions`);
      if (tokens[position] === ",") {
        position += 1;
        if (tokens[position] === ")") throw new Error(`${functionName} does not allow a trailing comma`);
      } else if (tokens[position] !== ")") throw new Error(`${functionName} arguments must be comma-separated`);
    }
    if (tokens[position++] !== ")" || !parts.some((part) => "key" in part || "parts" in part))
      throw new Error(`${functionName} requires one or more TOML fields`);
    return { kind: functionName, parts };
  };
  if (!(["join", "list"].includes(tokens[0]?.toLowerCase())) || tokens[1] !== "(") return null;
  const result = parseFunction();
  if (position !== tokens.length) throw new Error("unexpected content after function");
  return result;
}

// Recognition historically rejects abs/log2 extra arguments, while rendering old
// persisted formulas evaluates all arguments and uses the first. Keep both contracts.
function parseNumericSource(tokens: string[], recognition: boolean): NumericNode {
  let position = 0;
  const take = (token: string) => tokens[position] === token ? (position += 1, true) : false;
  const expression = (): NumericNode => {
    let left = product();
    while (tokens[position] === "+" || tokens[position] === "-") {
      const operator = tokens[position++] as "+" | "-";
      left = { kind: "binary", operator, left, right: product() };
    }
    return left;
  };
  const product = (): NumericNode => {
    let left = primary();
    while (tokens[position] === "*" || tokens[position] === "/") {
      const operator = tokens[position++] as "*" | "/";
      left = { kind: "binary", operator, left, right: primary() };
    }
    return left;
  };
  const primary = (): NumericNode => {
    if (tokens[position] === "+" || tokens[position] === "-") {
      const operator = tokens[position++] as "+" | "-";
      return { kind: "unary", operator, value: primary() };
    }
    if (take("(")) {
      const value = expression();
      if (!take(")")) throw new Error("括号未闭合");
      return value;
    }
    const token = tokens[position++];
    if (!token) throw new Error("公式缺少操作数");
    if (NUMBER.test(token)) return { kind: "number", value: Number(token) };
    if (!IDENTIFIER.test(token)) throw new Error(`无效的公式符号 ${token}`);
    if (take("(")) {
      if (recognition && !FUNCTIONS[token.toLowerCase()]) throw new Error(`不支持函数 ${token}`);
      const args: NumericNode[] = [];
      if (recognition || tokens[position] !== ")") {
        do { args.push(expression()); } while (take(","));
      }
      if (!take(")")) throw new Error("函数括号未闭合");
      if (recognition && args.length !== 1 && token.toLowerCase() !== "min" && token.toLowerCase() !== "max")
        throw new Error(`${token} 只接受一个参数`);
      if (!recognition && (!FUNCTIONS[token.toLowerCase()] || args.length === 0)) throw new Error("invalid function");
      return { kind: "call", name: token.toLowerCase(), args };
    }
    return { kind: "field", key: token };
  };
  const result = expression();
  if (position !== tokens.length) throw new Error(`公式末尾存在无效内容 ${tokens[position]}`);
  return result;
}

function compileFormula(source: string, recognition: boolean): CompiledImageColumnSource {
  const tokens = tokenizeImageColumnFormula(source);
  const composite = parseCompositeSource(tokens);
  return composite ? { kind: "composite", ast: composite }
    : { kind: "numeric", ast: parseNumericSource(tokens, recognition) };
}

/** Compile once for a caller-owned lifetime; no global AST/result cache. Invalid formulas throw. */
export function compileImageColumnSource(source: string): CompiledImageColumnSource {
  const trimmed = source.trim();
  if (!trimmed) return { kind: "empty" };
  return trimmed.startsWith("=") ? compileFormula(trimmed.slice(1), false) : { kind: "keyword", key: trimmed };
}

function compositeKeys(source: CompositeSource): string[] {
  return source.parts.flatMap((part) => "key" in part ? [part.key] : "parts" in part ? compositeKeys(part) : []);
}

/** Dependencies of a successfully compiled AST, in first-appearance order. */
export function compiledImageColumnSourceKeys(source: CompiledImageColumnSource): string[] {
  const numericKeys = (node: NumericNode): string[] => {
    switch (node.kind) {
      case "number": return [];
      case "field": return [node.key];
      case "unary": return numericKeys(node.value);
      case "binary": return [...numericKeys(node.left), ...numericKeys(node.right)];
      case "call": return node.args.flatMap(numericKeys);
    }
  };
  return [...new Set(source.kind === "composite" ? compositeKeys(source.ast)
    : source.kind === "numeric" ? numericKeys(source.ast) : source.kind === "keyword" ? [source.key] : [])];
}

function compositeText(source: CompositeSource, lookup: (key: string) => string): string {
  const values = source.parts.map((part) => "key" in part ? lookup(part.key)
    : "parts" in part ? compositeText(part, lookup) : part.literal);
  if (source.kind === "list") return `[${values.join(", ")}]`;
  return source.parts.some((part) => "literal" in part) ? values.join("") : values.join(", ");
}

function numericValue(node: NumericNode, lookup: (key: string) => string): number {
  switch (node.kind) {
    case "number": return node.value;
    case "field": {
      const value = Number(lookup(node.key));
      if (!Number.isFinite(value)) throw new Error("missing field");
      return value;
    }
    case "unary": {
      const value = numericValue(node.value, lookup);
      return node.operator === "-" ? -value : value;
    }
    case "binary": {
      const left = numericValue(node.left, lookup), right = numericValue(node.right, lookup);
      switch (node.operator) {
        case "+": return left + right;
        case "-": return left - right;
        case "*": return left * right;
        case "/": return left / right;
      }
    }
    case "call": {
      const values = node.args.map((arg) => numericValue(arg, lookup));
      // Preserve legacy recognition of inherited Object names without executing them.
      return Object.hasOwn(FUNCTIONS, node.name) ? FUNCTIONS[node.name](values) : NaN;
    }
  }
}

export function evaluateImageColumnSource(source: CompiledImageColumnSource, lookup: (key: string) => string): string {
  if (source.kind === "empty") return "-";
  // Raw-key lookup historically propagates lookup exceptions; formulas swallow them.
  if (source.kind === "keyword") return lookup(source.key);
  try {
    if (source.kind === "composite") return compositeText(source.ast, lookup);
    const result = numericValue(source.ast, lookup);
    return Number.isFinite(result) ? String(Number(result.toFixed(6))) : "-";
  } catch {
    return "-";
  }
}

export const AE_GAIN_PAIR_SOURCE = "=FLinkTar_old / BackTar_old(FLinkTar_new / BackTar_new)";
export function isAeGainPairSource(source: string): boolean {
  return /^=?\s*FLinkTar_old\s*\/\s*BackTar_old\s*\(\s*FLinkTar_new\s*\/\s*BackTar_new\s*\)$/i.test(source.trim());
}
export type ColumnSourceRecognition = { recognized: true; source: string; kind: "keyword" | "formula"; unverifiedKeys: string[] }
  | { recognized: false; reason: string };

export function recognizeImageColumnSource(source: string, knownKeys: ReadonlySet<string>, columnId?: string): ColumnSourceRecognition {
  const trimmed = source.trim();
  if (!trimmed) return { recognized: false, reason: "请输入关键字或公式" };
  if (columnId === "aeGain" && isAeGainPairSource(trimmed))
    return { recognized: true, source: AE_GAIN_PAIR_SOURCE, kind: "formula", unverifiedKeys: [] };
  const formula = trimmed.startsWith("=") ? trimmed : /[()+*/\s-]/.test(trimmed) ? `=${trimmed}` : null;
  if (!formula) return /^[A-Za-z_][A-Za-z0-9_.]*$/.test(trimmed)
    ? { recognized: true, source: trimmed, kind: "keyword", unverifiedKeys: knownKeys.has(trimmed) ? [] : [trimmed] }
    : { recognized: false, reason: "关键字只能包含字母、数字、下划线和点，且不能以数字开头" };
  try {
    const compiled = compileFormula(formula.slice(1), true);
    return { recognized: true, source: formula, kind: "formula", unverifiedKeys: compiledImageColumnSourceKeys(compiled).filter((key) => !knownKeys.has(key)) };
  } catch (error) {
    return { recognized: false, reason: error instanceof Error ? error.message : "无法识别公式" };
  }
}

export function imageColumnSourceKeys(source: string): string[] {
  const trimmed = source.trim();
  if (!trimmed) return [];
  if (isAeGainPairSource(trimmed)) return ["FLinkTar_old", "BackTar_old", "FLinkTar_new", "BackTar_new"];
  if (!trimmed.startsWith("=")) return [trimmed];
  try {
    const tokens = tokenizeImageColumnFormula(trimmed.slice(1));
    const composite = parseCompositeSource(tokens);
    if (composite) return [...new Set(compositeKeys(composite))];
    // Compatibility: legacy arithmetic dependency discovery is lexical, even for
    // invalid persisted formulas (e.g. '=A+'). Do not silently tighten migration.
    return [...new Set(tokens.filter((token, index) => IDENTIFIER.test(token)
      && !NUMBER.test(token) && tokens[index + 1] !== "("))];
  } catch {
    return [];
  }
}

export function customImageColumnText(source: string, lookup: (key: string) => string): string {
  // Keep raw lookup exception behavior outside the formula error boundary.
  const trimmed = source.trim();
  if (!trimmed) return "-";
  if (!trimmed.startsWith("=")) return lookup(trimmed);
  try { return evaluateImageColumnSource(compileImageColumnSource(trimmed), lookup); }
  catch { return "-"; }
}
