// Parse "Draft plan @14 #health" or "Deep work @9-12" into title, hour slot, length and category.
import { CATEGORIES } from './model.js';

const SLOT_RE = /(^|\s)@(\d{1,2})(?::00)?(?:-(\d{1,2})(?::00)?)?(?=\s|$)/;
const CAT_RE = new RegExp(`(^|\\s)#(${CATEGORIES.map((c) => c.id).join('|')})(?=\\s|$)`, 'i');

const validRange = (m) => m[3] === undefined || (Number(m[3]) > Number(m[2]) && Number(m[3]) <= 24);

const take = (text, re, accept) => {
  const m = text.match(re);
  return m && accept(m) ? { value: m[2], end: m[3], rest: text.replace(m[0], m[1]) } : { value: null, rest: text };
};

export const parseQuickAdd = (text) => {
  const slotPart = take(String(text), SLOT_RE, (m) => Number(m[2]) <= 23 && validRange(m));
  const catPart = take(slotPart.rest, CAT_RE, () => true);
  return {
    title: catPart.rest.replace(/\s+/g, ' ').trim(),
    slot: slotPart.value === null ? null : Number(slotPart.value),
    hours: slotPart.end === undefined || slotPart.value === null ? null : Number(slotPart.end) - Number(slotPart.value),
    category: catPart.value ? catPart.value.toLowerCase() : null,
  };
};
