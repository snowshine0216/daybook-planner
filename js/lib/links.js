// Links in free text (pure). Find them, and check that a link the model returned was copied verbatim from the text.
// Prose punctuation (incl. CJK) ends a link; letters of any script inside a scheme link are part of it.
const STOP = '\\s<>"，。、；：！？（）【】「」《》—…';
const SCHEME_LINK = new RegExp(`https?:\\/\\/[^${STOP}]+`, 'gi');
const TLDS = 'com|net|org|io|dev|ai|app|edu|gov|cn|co|me|tv|info|xyz|uk|de|jp|fr|ru|so|sh|gg|ly|to|in|us|cc|tech|site|blog|page|wiki';
const BARE_LINK = new RegExp(`(?<![\\w@./:-])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+(?:${TLDS})(?![\\w-])(?:\\/[^${STOP}]*)?`, 'gi');
const TRAIL = /[.,;:!?'"]+$/;
const count = (s, ch) => s.split(ch).length - 1;

export const trimLink = (link) => {
  const t = link.replace(TRAIL, '');
  return t.endsWith(')') && count(t, ')') > count(t, '(') ? trimLink(t.slice(0, -1)) : t;
};

export const extractLinks = (text) => {
  const s = String(text ?? '');
  const scheme = (s.match(SCHEME_LINK) ?? []).map(trimLink);
  const rest = s.replace(SCHEME_LINK, (m) => ' '.repeat(m.length));
  const bare = (rest.match(BARE_LINK) ?? []).map(trimLink);
  return [...new Set([...scheme, ...bare])];
};

export const occurrences = (text, link) => (link ? String(text ?? '').split(link).length - 1 : 0);

// ASCII characters that would continue a link: the copy must not start or stop in the middle of one.
const LINK_CHAR = /[A-Za-z0-9/_~%#?=&+@:.-]/;
const continues = (ch) => Boolean(ch) && LINK_CHAR.test(ch);
// After the copy: prose, the end, or a sentence '.'/':' that is not followed by more link characters.
const endsAt = (text, j) => !continues(text[j]) || (/[.:]/.test(text[j]) && !continues(text[j + 1]));
const boundedAt = (text, link, i) => !continues(text[i - 1]) && endsAt(text, i + link.length);

const positions = (text, link) => {
  const at = (from, acc) => { const i = text.indexOf(link, from); return i < 0 ? acc : at(i + 1, [...acc, i]); };
  return at(0, []);
};

// A copy that stops where the text's link goes on is cut off (NS1): the link continues with ASCII, like "(", the copy
// ends on a separator, like "/" before "卡尔曼", or it stops between two non-ASCII letters. "x" + "を" is a real end.
const SEPARATOR = /[/_\-=?&#%(]$/;
// Non-ASCII on both sides of the cut: the copy stopped inside a word like 卡尔曼|滤波 (T4 re-grade NS1′).
const nonAscii = (ch) => Boolean(ch) && /[^\x00-\x7f]/.test(ch);
const cutOff = (text, l, i) => extractLinks(text).some((full) => full.length > l.length && full.startsWith(l)
  && positions(text, full).includes(i) && (/[\x21-\x7e]/.test(full[l.length]) || SEPARATOR.test(l) || (nonAscii(l.at(-1)) && nonAscii(full[l.length]))));

export const isVerbatimLink = (text, link) => {
  const s = String(text ?? '');
  const l = String(link ?? '').trim();
  if (l.length < 4 || /\s/.test(l) || !l.includes('.')) return false;
  return positions(s, l).some((i) => boundedAt(s, l, i) && !cutOff(s, l, i));
};
