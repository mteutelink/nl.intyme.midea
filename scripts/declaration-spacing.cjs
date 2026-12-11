// Check/fix declaration spacing using TypeScript's parser, not text patterns.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const fix = process.argv.includes('--write');
const roots = process.argv
  .slice(2)
  .filter(arg => arg !== '--write' && arg !== '--check');
let failed = false;

function files(root) {
  if (!fs.existsSync(root)) throw new Error('Missing source path: ' + root);
  if (!fs.statSync(root).isDirectory()) return [root];
  return fs.readdirSync(root, {withFileTypes: true}).flatMap(entry => {
    const name = path.join(root, entry.name);
    return entry.isDirectory() ? files(name) : [name];
  });
}

function isFunction(node) {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isConstructorDeclaration(node) ||
    ts.isGetAccessorDeclaration(node) ||
    ts.isSetAccessorDeclaration(node) ||
    ts.isClassDeclaration(node) ||
    (ts.isVariableStatement(node) &&
      node.declarationList.declarations.some(
        d =>
          d.initializer &&
          (ts.isArrowFunction(d.initializer) ||
            ts.isFunctionExpression(d.initializer)),
      ))
  );
}

function formatSpacing(file) {
  const source = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(
    file,
    source,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS,
  );
  if (sf.parseDiagnostics.length) throw new Error('Cannot parse ' + file);
  const positions = new Set();

  function scan(nodes) {
    for (let i = 1; i < nodes.length; i++) {
      const previous = nodes[i - 1],
        current = nodes[i];
      if (!isFunction(previous) && !isFunction(current)) continue;
      // Preserve same-line trailing comments and leading documentation.
      const between = source.slice(previous.end, current.getStart(sf, true));
      const newline = between.indexOf('\n');
      if (newline < 0 || !/^[ \t]*\n/.test(between.slice(newline + 1))) {
        if (newline >= 0) positions.add(previous.end + newline + 1);
      }
    }
  }

  function visit(node) {
    if (ts.isSourceFile(node) || ts.isBlock(node) || ts.isModuleBlock(node))
      scan(node.statements);
    if (ts.isClassDeclaration(node) || ts.isClassExpression(node))
      scan(node.members);
    ts.forEachChild(node, visit);
  }

  visit(sf);
  if (!positions.size) return;
  if (!fix) {
    console.error(
      file +
        ': missing blank lines at ' +
        positions.size +
        ' declaration boundaries',
    );
    failed = true;
    return;
  }
  let output = source;
  for (const pos of [...positions].sort((a, b) => b - a))
    output = output.slice(0, pos) + '\n' + output.slice(pos);
  fs.writeFileSync(file, output);
}

for (const file of roots
  .flatMap(files)
  .filter(name => /\.(?:ts|js|cjs)$/.test(name) && !name.endsWith('.d.ts')))
  formatSpacing(file);
if (failed) process.exitCode = 1;
