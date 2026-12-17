// Intake links (pure): keep only links the model copied verbatim, keep a link on no more rows than the text has it,
// and attach links the model left out to the row whose title matches their line, never to an unrelated row.
import { extractLinks, isVerbatimLink, occurrences, trimLink } from './links.js';

const warn = (d, message) => ({ index: d?.index ?? null, field: 'resources', message, draftId: d?.draftId ?? null });
// Words, and for CJK runs their 2-character pieces: one shared character (完, 学) is not a match.
const CJK = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+$/u;
const pieces = (w) => (CJK.test(w) && w.length > 1 ? Array.from({ length: w.length - 1 }, (_, i) => w.slice(i, i + 2)) : [w]);
const tokens = (s) => new Set((String(s).toLowerCase().replace(/https?:\/\/\S+/gi, ' ')
  .match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+|[\p{L}\p{N}]+/gu) ?? []).flatMap(pieces).filter((t) => !/^\d+$/.test(t)));
const lineOf = (text, link) => String(text).split('\n').find((l) => l.includes(link)) ?? '';
// Share of the title's words found on the link's line; a match needs at least half of them.
const score = (text, link, title) => {
  const line = tokens(lineOf(text, link));
  const own = [...tokens(title)];
  return own.length ? own.filter((t) => line.has(t)).length / own.length : 0;
};
const MATCH = 0.5;

export const honestLinks = (raw, text) => {
  const list = (Array.isArray(raw) ? raw : []).map((r) => String(r).trim()).filter(Boolean);
  return { kept: [...new Set(list.filter((r) => isVerbatimLink(text, r)).map(trimLink))], dropped: list.filter((r) => !isVerbatimLink(text, r)) };
};

const without = (drafts, idx, link) => drafts.map((d, i) => (idx.includes(i) ? { ...d, resources: d.resources.filter((r) => r !== link) } : d));

// A link the user wrote once belongs to one row: the best-matching rows keep it, the others lose it with a warning.
export const dedupeLinks = (drafts, text) => [...new Set(drafts.flatMap((d) => d.resources))].reduce((acc, link) => {
  const holders = acc.drafts.map((d, i) => i).filter((i) => acc.drafts[i].resources.includes(link));
  const allowed = Math.max(1, occurrences(text, link));
  if (holders.length <= allowed) return acc;
  const keep = [...holders].sort((x, y) => score(text, link, acc.drafts[y].title) - score(text, link, acc.drafts[x].title) || x - y).slice(0, allowed);
  const losers = holders.filter((i) => !keep.includes(i));
  const note = (i) => warn(acc.drafts[i], `${link} is in your text ${allowed === 1 ? 'once' : `${allowed} times`}; kept it on "${acc.drafts[keep[0]].title}".`);
  return { drafts: without(acc.drafts, losers, link), warnings: [...acc.warnings, ...losers.map(note)] };
}, { drafts, warnings: [] });

const covered = (drafts, link) => drafts.some((d) => d.resources.some((r) => r === link || link.startsWith(r)));

// Links the model left out go to the row whose title shares words with the link's line; otherwise they stay loose.
export const attachLeftovers = (drafts, text) => extractLinks(text).filter((l) => !covered(drafts, l)).reduce((acc, link) => {
  const best = acc.drafts.reduce((b, d, i) => (score(text, link, d.title) >= MATCH && (b < 0 || score(text, link, d.title) > score(text, link, acc.drafts[b].title)) ? i : b), -1);
  if (best < 0) return { ...acc, warnings: [...acc.warnings, warn(null, `${link} from your text is not on any row. Add it to a row if it belongs there.`)] };
  const target = acc.drafts[best];
  return { drafts: acc.drafts.map((d, i) => (i === best ? { ...d, resources: [...d.resources, link] } : d)),
    warnings: [...acc.warnings, warn(target, `Attached ${link} from your text to "${target.title}".`)] };
}, { drafts, warnings: [] });
