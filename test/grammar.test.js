// Grammar tests: tokenizes snippets (and the whole oxidized corpus) with vscode-textmate +
// vscode-oniguruma. Resolve the libs from node_modules, or from an installed VS Code
// (NODE_PATH=/usr/lib/code/node_modules). Run: node test/grammar.test.js [corpus-dir...]
const fs = require('fs');
const path = require('path');
const vsctm = require('vscode-textmate');
const oniguruma = require('vscode-oniguruma');

const wasm = fs.readFileSync(require.resolve('vscode-oniguruma/release/onig.wasm')).buffer;
const onigLib = oniguruma.loadWASM(wasm).then(() => ({
  createOnigScanner: (p) => new oniguruma.OnigScanner(p),
  createOnigString: (s) => new oniguruma.OnigString(s),
}));
const grammarPath = path.join(__dirname, '..', 'syntaxes', 'oxidized.tmLanguage.json');
const registry = new vsctm.Registry({
  onigLib,
  loadGrammar: async (scope) =>
    scope === 'source.oxidized' ? vsctm.parseRawGrammar(fs.readFileSync(grammarPath, 'utf8'), grammarPath) : null,
});

function tokenize(grammar, text) {
  const out = [];
  let rules = vsctm.INITIAL;
  for (const line of text.split('\n')) {
    const r = grammar.tokenizeLine(line, rules);
    for (const t of r.tokens) out.push({ text: line.slice(t.startIndex, t.endIndex), scopes: t.scopes });
    rules = r.ruleStack;
  }
  return out;
}

// [source, token text, scope substring that token must carry]
const CASES = [
  ['if x > 1 { 1 } else { 2 }', 'if', 'keyword.control'],
  ['let y = if a { 1 } else { 2 }', 'else', 'keyword.control'],
  ['fn area(self) -> Float {', 'area', 'entity.name.function'],
  ['fn area(self) -> Float {', 'self', 'variable.language.self'],
  ['fn area(self) -> Float {', 'Float', 'storage.type'],
  ['fn area(self) -> Float {', '->', 'separator.arrow'],
  ['const fn fact(n: Int) -> Int {', 'const', 'storage.modifier'],
  ['native fn host(x: Int) -> Int;', 'native', 'storage.modifier'],
  ['fn largest<T: Ord + Show>(a: T) {', 'Ord', 'entity.name.type'],
  ['fn largest<T: Ord + Show>(a: T) {', '+', 'keyword.operator.bound'],
  ['fn largest<T: Ord + Show>(a: T) {', 'largest', 'entity.name.function'],
  ['trait Shape {', 'trait', 'keyword.declaration.type'],
  ['trait Shape {', 'Shape', 'entity.name.type'],
  ['impl Shape for Rect {', 'for', 'keyword.control.for'],
  ['impl Shape for Rect {', 'Rect', 'entity.name.type'],
  ['import "shapes.ox" as shapes', 'as', 'keyword.control.as'],
  ['import "shapes.ox" as shapes', 'shapes', 'entity.name.namespace'],
  ['match r { Result::Ok(v) => v, Result::Err(e) => 0 }', '=>', 'fat-arrow'],
  ['match r { Result::Ok(v) => v, Result::Err(e) => 0 }', 'Ok', 'entity.name.function'],
  ['match r { Result::Ok(v) => v, Result::Err(e) => 0 }', '::', 'punctuation.accessor'],
  ['let s = "a {x + 1} b {{lit}}"', 'x', 'meta.interpolation'],
  ['let s = "a {m["k"]} b"', 'k', 'string.quoted.double.nested'],
  ['let s = "{{lit}}"', '{{', 'constant.character.escape.brace'],
  ['let s = "tab\\t"', '\\t', 'constant.character.escape'],
  ['let z = t.0 + t.1.0', '0', 'constant.numeric.integer.tuple-index'],
  ['let z = 1.5e3 + 2', '1.5e3', 'constant.numeric.float'],
  ['let r = 0..10', '..', 'keyword.operator.range'],
  ['x += 1', '+=', 'assignment.compound'],
  ['x %= 3', '%=', 'assignment.compound'],
  ['a == b && c != d', '&&', 'keyword.operator.logical'],
  ['fn __eq__(self, o) {', '__eq__', 'entity.name.function.operator'],
  ['fn __lt__(self, o) {', '__lt__', 'entity.name.function.operator'],
  ['let xs = sort_by(xs, f)', 'sort_by', 'support.function.builtin'],
  ['let n = bit_xor(a, b) + shl(1, 3)', 'shl', 'support.function.builtin'],
  ['let c = chr(ord("a") + 1)', 'chr', 'support.function.builtin'],
  ['let i = index_of(xs, 3)', 'index_of', 'support.function.builtin'],
  ['let s = sum(reverse(xs))', 'reverse', 'support.function.builtin'],
  ['let p = Rect(w: 1.0, h: 2.0)', 'Rect', 'entity.name.type.constructor'],
  ['r.area()', 'area', 'entity.name.function.method'],
  ['r.width', 'width', 'variable.other.property'],
  ['let b: Box<Node> = None', 'Box', 'storage.type'],
  ['let n = None', 'None', 'constant.language'],
  ['print(1) # hash comment', '# hash comment', 'comment.line.number-sign'],
  ['print(1) // slash comment', '// slash comment', 'comment.line.double-slash'],
  ['let f = fn(x) { return x * 2 }', 'return', 'keyword.control'],
  ['let f = fn(x) { return x * 2 }', 'f', null],
];

async function main() {
  const grammar = await registry.loadGrammar('source.oxidized');
  let fail = 0;
  for (const [src, tok, want] of CASES) {
    const toks = tokenize(grammar, src);
    const hit = toks.find((t) => t.text === tok) || toks.find((t) => t.text.includes(tok));
    if (!hit) { console.log(`FAIL no token ${JSON.stringify(tok)} in ${src}`); fail++; continue; }
    const joined = hit.scopes.join(' ');
    if (want === null) {
      if (/keyword|entity|storage|support|constant/.test(joined.replace('source.oxidized', ''))) { console.log(`FAIL ${tok} should be plain: ${joined}`); fail++; }
    } else if (!joined.includes(want)) {
      console.log(`FAIL ${JSON.stringify(src)}: ${JSON.stringify(tok)} scopes=[${joined}] want ~${want}`);
      fail++;
    }
  }
  console.log(`${CASES.length - fail}/${CASES.length} targeted cases pass`);

  // Corpus: every line must tokenize (no exceptions), no string/interpolation state leaks past a line end
  // unless a multi-line string, and keywords from the real lexer are all recognised.
  const dirs = process.argv.slice(2);
  let files = 0, lines = 0, leaks = 0;
  const KW = ['let','fn','if','else','while','for','in','break','continue','struct','impl','enum','match','as','import','return','native','trait','const','print','assert','true','false','None'];
  for (const d of dirs) {
    for (const f of fs.readdirSync(d).filter((x) => x.endsWith('.ox'))) {
      const text = fs.readFileSync(path.join(d, f), 'utf8');
      const toks = tokenize(grammar, text);
      files++; lines += text.split('\n').length;
      for (const t of toks) {
        const s = t.scopes.join(' ');
        if (KW.includes(t.text) && !/string|comment|meta.interpolation/.test(s) && !/keyword|storage|constant|support/.test(s)) {
          console.log(`FAIL ${f}: keyword ${t.text} scopes=${s}`); fail++;
        }
      }
      // the final line state must be back at top level
      let rules = vsctm.INITIAL;
      for (const line of text.split('\n')) rules = grammar.tokenizeLine(line, rules).ruleStack;
      if (rules.depth > 1) { console.log(`FAIL ${f}: grammar left open at EOF (depth ${rules.depth})`); leaks++; fail++; }
    }
  }
  if (dirs.length) console.log(`corpus: ${files} files, ${lines} lines tokenized, ${leaks} unterminated states`);
  process.exit(fail ? 1 : 0);
}
main();
