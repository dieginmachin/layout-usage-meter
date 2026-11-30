export { parseHTML, textOf } from './html.js';
export { readEmail, splitRows, measure } from './email.js';
export { classify, tidy, MODULE_TYPES, typeLabel, typeColor, baseType } from './classify.js';
export { readFigmaFile, fetchFigmaFile, parseFigmaUrl } from './figma.js';
export { meter, fingerprint, layoutName, dateFromName, toCSV, DEFAULTS } from './meter.js';
export { CREDIT_DEFAULTS, FAMILIES, familyOf, isSection, toLedger, creditStats, creditNote, instances, suggestions, applySwap, undoSwap } from './credits.js';

import { readEmail } from './email.js';
import { dateFromName } from './meter.js';

// Turn one HTML file into the record the meter wants.
export function emailFromHTML(html, { name = '', date = null, id = null } = {}) {
  const read = readEmail(html);
  return {
    id: id || `html:${name}`,
    name: read.title || name.replace(/\.(html?|eml)$/i, ''),
    file: name,
    source: 'html',
    date: dateFromName(name) || date,
    modules: read.modules,
  };
}
