// Shared viewport & title containment assertions for mobile/desktop browser journeys (C15, D5).
export const checkViewportContainment = (rect, viewport) => {
  if (!rect || rect.width <= 0 || rect.height <= 0) return { ok: false, reason: 'element missing or zero size' };
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  const fits = rect.x >= -1 && rect.y >= -1 && right <= viewport.width + 1 && bottom <= viewport.height + 1;
  return fits ? { ok: true, reason: 'contained' } : { ok: false, reason: `rect (${Math.round(rect.x)},${Math.round(rect.y)} ${Math.round(rect.width)}x${Math.round(rect.height)}) exceeds ${viewport.width}x${viewport.height}` };
};

export const checkTitleContainment = (titleRect, slotRect) => {
  if (!titleRect || !slotRect || titleRect.height <= 0) return { ok: false, reason: 'missing title or slot' };
  const fits = titleRect.top >= slotRect.top - 1 && titleRect.bottom <= slotRect.bottom + 1
    && titleRect.left >= slotRect.left - 1 && titleRect.right <= slotRect.right + 1;
  return fits ? { ok: true, reason: 'contained' } : { ok: false, reason: 'title overflows its slot' };
};

export const probeSeededTitleOverflow = async (tab) => tab.locator('.tl-item [data-item="j7-long"] .title').evaluate((title) => {
  const slot = title.closest('.tl-item').getBoundingClientRect();
  const prev = title.getAttribute('style') ?? '';
  title.setAttribute('style', 'position:relative;overflow:visible;white-space:nowrap;display:inline-block;width:900px;max-width:none;');
  const bad = title.getBoundingClientRect();
  title.setAttribute('style', prev);
  const good = title.getBoundingClientRect();
  const toObj = (r) => ({ top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height });
  return { slot: toObj(slot), bad: toObj(bad), good: toObj(good), len: title.textContent.length };
});

export const probeSeededCalendarOverflow = async (page, calendar) => {
  const viewport = page.viewportSize();
  const good = await calendar.boundingBox();
  await calendar.evaluate((el) => { el.dataset.prevStyle = el.getAttribute('style') ?? ''; el.style.minHeight = '1200px'; });
  const bad = await calendar.boundingBox();
  await calendar.evaluate((el) => { el.setAttribute('style', el.dataset.prevStyle ?? ''); delete el.dataset.prevStyle; });
  return {
    good: checkViewportContainment(good, viewport),
    bad: checkViewportContainment(bad, viewport),
  };
};
