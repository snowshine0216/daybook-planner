// Pure 9-cell journal & 对标 custom standards model (R8).
export const GRID_TEMPLATE_ID = 'reflect-grid-template';

export const DEFAULT_GRID_CELLS = Object.freeze([
  { id: 'c1', title: '每日小记', prompt: '天气、心情、身体、起床与就寝' },
  { id: 'c2', title: '今日摘要', prompt: '纪念日与最重要的三件事' },
  { id: 'c3', title: '理财与金钱', prompt: '收支或账户变化' },
  { id: 'c4', title: '昨日成功', prompt: '写下最多五件开心或有成就感的小事' },
  { id: 'c5', title: '人际关系', prompt: '昨天的收获、今天想联系谁' },
  { id: 'c6', title: '工作 / 创意 / 兴趣', prompt: '昨天的进展与今天的灵感' },
  { id: 'c7', title: '每日箴言', prompt: '昨天的一句话或感悟' },
  { id: 'c8', title: '健康', prompt: '昨天的饮食、锻炼与身体感受' },
  { id: 'c9', title: '阅读 / 信息', prompt: '文章、链接与想试的做法' },
]);

export const STANDARD_STARTERS = Object.freeze([
  { id: 'proactive', title: '积极主动', prompt: '我做了哪件自己能控制的事？' },
  { id: 'first-things', title: '要事第一', prompt: '为长期目标，我拒绝了什么？' },
  { id: 'win-win', title: '双赢与倾听', prompt: '我先复述对方的需要了吗？' },
]);

/** @param {readonly Record<string, any>[]} settings */
export const gridTemplateFrom = (settings) => {
  const doc = (settings ?? []).find((s) => s.id === GRID_TEMPLATE_ID);
  if (!Array.isArray(doc?.cells) || doc.cells.length !== 9) return DEFAULT_GRID_CELLS.map((c) => ({ ...c, custom: false }));
  return DEFAULT_GRID_CELLS.map((def, idx) => {
    const saved = doc.cells.find((/** @type {any} */ c) => c.id === def.id) ?? doc.cells[idx];
    return {
      id: def.id,
      title: String(saved?.title || def.title),
      prompt: String(saved?.prompt ?? def.prompt),
      custom: Boolean(saved?.custom),
    };
  });
};

/** @param {Record<string, any> | null | undefined} review @param {readonly Record<string, any>[]} template */
export const cellsForReview = (review, template = DEFAULT_GRID_CELLS) => {
  const savedList = Array.isArray(review?.grid?.cells) ? review.grid.cells : [];
  const byId = new Map(savedList.map((/** @type {any} */ c) => [c.id, c]));
  return DEFAULT_GRID_CELLS.map((def, idx) => {
    const tpl = template.find((t) => t.id === def.id) ?? template[idx] ?? def;
    const saved = byId.get(def.id);
    if (saved) {
      return {
        id: def.id,
        title: String(saved.title || tpl.title),
        prompt: String(saved.prompt ?? tpl.prompt),
        text: String(saved.text ?? ''),
        custom: Boolean(saved.custom),
      };
    }
    return { id: def.id, title: tpl.title, prompt: tpl.prompt, text: '', custom: Boolean(tpl.custom) };
  });
};

/** @param {readonly Record<string, any>[] | null | undefined} existingCells @param {readonly Record<string, any>[]} template @param {string} cellId @param {{ title?: string, prompt?: string, text?: string, custom?: boolean }} patch */
export const updateGridCell = (existingCells, template, cellId, patch) => {
  const base = cellsForReview(existingCells ? { grid: { cells: existingCells } } : null, template);
  return base.map((c) => (c.id !== cellId ? c : {
    ...c,
    ...(patch.title !== undefined ? { title: String(patch.title).trim() || c.title } : {}),
    ...(patch.prompt !== undefined ? { prompt: String(patch.prompt).trim() } : {}),
    ...(patch.text !== undefined ? { text: String(patch.text) } : {}),
    ...(patch.custom !== undefined ? { custom: Boolean(patch.custom) } : {}),
  }));
};

/** @param {readonly Record<string, any>[]} cells @param {string} now */
export const buildGridTemplateDoc = (cells, now) => ({
  id: GRID_TEMPLATE_ID,
  cells: DEFAULT_GRID_CELLS.map((def, idx) => {
    const src = (cells ?? []).find((c) => c.id === def.id) ?? cells?.[idx] ?? def;
    return { id: def.id, title: String(src.title || def.title), prompt: String(src.prompt ?? def.prompt), custom: Boolean(src.custom) };
  }),
  updatedAt: now,
});
