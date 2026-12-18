// Pure entity-keyed draft store for Completion and Reflect forms (F1, F2, F4).

/** @param {string} scope @param {string} id */
export const draftKey = (scope, id) => `${scope}:${id}`;

/** @param {Record<string, any> | null | undefined} drafts @param {string} key */
export const getDraft = (drafts, key) => drafts?.[key] ?? null;

/** @param {Record<string, any> | null | undefined} drafts @param {string} key */
export const dirtyOf = (drafts, key) => drafts?.[key]?.dirty ?? null;

/** @param {Record<string, any> | null | undefined} drafts @param {string} key @param {string} field @param {any} value @param {string | null} [baseStamp] */
export const setDraftField = (drafts, key, field, value, baseStamp = null) => {
  const prev = drafts?.[key];
  const stamp = prev && prev.baseStamp !== undefined ? prev.baseStamp : baseStamp;
  return {
    ...(drafts ?? {}),
    [key]: { baseStamp: stamp, dirty: { ...(prev?.dirty ?? {}), [field]: value } },
  };
};

/** @param {Record<string, any> | null | undefined} drafts @param {string} key @param {Record<string, any>} fields @param {string | null} [baseStamp] */
export const setDraftFields = (drafts, key, fields, baseStamp = null) => {
  const prev = drafts?.[key];
  const stamp = prev && prev.baseStamp !== undefined ? prev.baseStamp : baseStamp;
  return {
    ...(drafts ?? {}),
    [key]: { baseStamp: stamp, dirty: { ...(prev?.dirty ?? {}), ...fields } },
  };
};

/** @param {Record<string, any> | null | undefined} drafts @param {string} key */
export const clearDraft = (drafts, key) => {
  if (!drafts || !Object.hasOwn(drafts, key)) return drafts ?? {};
  const entries = Object.entries(drafts).filter(([k]) => k !== key);
  return Object.fromEntries(entries);
};

/** @param {Record<string, any> | null | undefined} drafts @param {string} prefix */
export const clearDraftPrefix = (drafts, prefix) => {
  if (!drafts) return {};
  return Object.fromEntries(Object.entries(drafts).filter(([k]) => !k.startsWith(prefix)));
};

/** @param {Record<string, any> | null | undefined} drafts @param {string | null} [excludeId] */
export const pendingCompletionIds = (drafts, excludeId = null) => Object.entries(drafts ?? {})
  .filter(([k, v]) => k.startsWith('comp:') && k.slice(5) !== excludeId
    && Boolean(String(v?.dirty?.accomplished ?? '').trim() || String(v?.dirty?.unfinished ?? '').trim()))
  .map(([k]) => k.slice(5));
