// Draws a layout as a tiny wireframe email: one block per module.
// Shared by the app, the landing page and the launch film.
import { baseType, typeLabel } from '../src/core/index.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function block(type) {
  const b = baseType(type);
  const n = Number((/-(\d+)$/.exec(type) || [])[1] || 0);
  const cells = (k, cls) => Array.from({ length: k }, () => `<i class="${cls}"></i>`).join('');
  let inner = '';
  if (b === 'header') inner = '<i class="w-logo"></i>';
  else if (b === 'nav') inner = cells(4, 'w-dash');
  else if (b === 'hero') inner = '<i class="w-pic"></i><i class="w-h"></i><i class="w-l s"></i><i class="w-btn"></i>';
  else if (b === 'hero-split') inner = '<i class="w-pic"></i><span><i class="w-h"></i><i class="w-l"></i><i class="w-btn"></i></span>';
  else if (b === 'hero-text') inner = '<i class="w-h"></i><i class="w-l s"></i><i class="w-btn"></i>';
  else if (b === 'feature') inner = '<i class="w-pic"></i><span><i class="w-h"></i><i class="w-l"></i><i class="w-l s"></i></span>';
  else if (b === 'image') inner = '<i class="w-pic"></i>';
  else if (b === 'heading') inner = '<i class="w-h"></i>';
  else if (b === 'text') inner = '<i class="w-l"></i><i class="w-l"></i><i class="w-l"></i><i class="w-l s"></i>';
  else if (b === 'grid') inner = Array.from({ length: n || 2 }, () => '<span><i class="w-pic"></i><i class="w-l"></i><i class="w-l s"></i></span>').join('');
  else if (b === 'columns') inner = Array.from({ length: n || 2 }, () => '<span><i class="w-dot"></i><i class="w-l"></i></span>').join('');
  else if (b === 'offer') inner = '<i class="w-l"></i>';
  else if (b === 'cta') inner = '<i class="w-btn"></i>';
  else if (b === 'reviews') inner = '<i class="w-stars"></i><i class="w-l"></i><i class="w-l s"></i>';
  else if (b === 'social') inner = cells(3, 'w-dot');
  else if (b === 'footer') inner = '<i class="w-l s"></i><i class="w-l xs"></i>';
  else inner = '<i class="w-l"></i>';
  return `<div class="w-b w-${b}" title="${esc(typeLabel(type))}">${inner}</div>`;
}

export function wire(modules, cls = '') {
  return `<div class="wire ${cls}" role="img" aria-label="${esc(modules.map(typeLabel).join(', '))}">${modules.map(block).join('')}</div>`;
}
