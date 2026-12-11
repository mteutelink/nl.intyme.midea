function instrument(label, width = 240, height = 140) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
  svg.setAttribute('class', 'instrument');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  return svg;
}

function draw(svg, tag, attrs, value) {
  const node = document.createElementNS(svg.namespaceURI, tag);
  Object.entries(attrs).forEach(([key, val]) =>
    node.setAttribute(key, String(val)),
  );
  if (value !== undefined) node.textContent = value;
  svg.append(node);
  return node;
}

function instrumentText(svg, x, y, value, size = 12, color = 'var(--ink)') {
  return draw(
    svg,
    'text',
    {x, y, fill: color, 'font-size': size, 'text-anchor': 'middle'},
    value,
  );
}

function ring(svg, x, y, r, fraction, color, offset = 0, width = 12) {
  draw(svg, 'circle', {
    cx: x,
    cy: y,
    r,
    fill: 'none',
    stroke: color,
    'stroke-width': width,
    pathLength: 100,
    'stroke-dasharray': Math.max(0, Math.min(1, fraction)) * 100 + ' 100',
    'stroke-dashoffset': -offset * 100,
    transform: 'rotate(-90 ' + x + ' ' + y + ')',
  });
}
