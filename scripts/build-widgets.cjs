// Inline the browser assets: a widget can render without secondary requests.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const widgets = path.join(root, 'widgets');

function indent(text) {
  return text
    .trimEnd()
    .split('\n')
    .map(line => (line ? '      ' + line : ''))
    .join('\n');
}

for (const name of fs.readdirSync(widgets)) {
  const source = path.join(widgets, name, 'public');
  if (!fs.existsSync(path.join(source, 'widget.js'))) continue;
  const js = fs.readFileSync(path.join(source, 'widget.js'), 'utf8');
  const css = fs.readFileSync(path.join(source, 'style.css'), 'utf8');
  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <!-- prettier-ignore -->
    <style>
${indent(css)}
    </style>
  </head>
  <body class="homey-widget">
    <main id="root" aria-live="polite">
      <div class="status">Loading Midea…</div>
    </main>
    <p id="notice" role="status"></p>
    <!-- prettier-ignore -->
    <script>
${indent(js)}
    </script>
  </body>
</html>
`;
  const target = path.join(root, '.homeybuild', 'widgets', name, 'public');
  fs.mkdirSync(target, {recursive: true});
  // Homey CLI copies assets before invoking npm run build.
  // Generate source and packaged versions; preserve old URLs for cached views.
  fs.writeFileSync(path.join(source, 'index.html'), html);
  fs.writeFileSync(path.join(target, 'index.html'), html);
  fs.copyFileSync(
    path.join(source, 'widget.js'),
    path.join(target, 'widget.js'),
  );
  fs.copyFileSync(
    path.join(source, 'style.css'),
    path.join(target, 'style.css'),
  );
}
