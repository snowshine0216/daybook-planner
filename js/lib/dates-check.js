// Pure YYYY-MM-DD validator without circular dependencies.
import { addDays } from './dates.js';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const validDate = (d) => typeof d === 'string' && DATE_RE.test(d) && addDays(d, 0) === d;
