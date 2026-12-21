// Text always goes in as text, never HTML, so notes can't inject anything.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

export function art(viewBox, layers, label) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', viewBox);
  if (label) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
  } else svg.setAttribute('aria-hidden', 'true');
  for (const { id, x = 0, y = 0, className = '' } of layers) {
    const use = document.createElementNS(ns, 'use');
    use.setAttribute('href', `#${id}`);
    use.setAttribute('x', x);
    use.setAttribute('y', y);
    use.setAttribute('class', className);
    svg.append(use);
  }
  return svg;
}
