// Tiny DOM helpers: keeps views free of framework deps.

/**
 * el('div.card', { onclick }, ...children)
 * Tag string supports #id and .class shorthand: 'button.btn.primary#save'
 */
export function el(spec, attrs, ...children) {
  const m = String(spec).match(/^([a-zA-Z0-9-]+)?((?:[.#][\w-]+)*)$/);
  if (!m) throw new Error(`bad element spec: ${spec}`);
  const node = document.createElement(m[1] || 'div');
  for (const token of (m[2] || '').match(/[.#][\w-]+/g) || []) {
    if (token[0] === '.') node.classList.add(token.slice(1));
    else node.id = token.slice(1);
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (k === 'html') node.innerHTML = v;
    else if (k in node && k !== 'list' && k !== 'form') node[k] = v;
    else node.setAttribute(k, v);
  }
  append(node, children);
  return node;
}

function append(node, children) {
  for (const child of children) {
    if (child == null || child === false) continue;
    if (Array.isArray(child)) append(node, child);
    else node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

/** Replace everything inside `target` with `children`. */
export function render(target, ...children) {
  target.replaceChildren();
  append(target, children);
  return target;
}

export function on(target, type, handler, opts) {
  target.addEventListener(type, handler, opts);
  return () => target.removeEventListener(type, handler, opts);
}

/** Non-blocking toast, bottom of screen. */
export function toast(message) {
  const node = el('div.toast', {}, message);
  document.body.append(node);
  requestAnimationFrame(() => node.classList.add('show'));
  setTimeout(() => {
    node.classList.remove('show');
    setTimeout(() => node.remove(), 250);
  }, 2200);
}
