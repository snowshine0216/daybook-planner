// Browser I/O for plan files (T8): save text as a download; the server's plan routes (snapshot, replace with typed confirm).
export const downloadText = (name, text, type) => {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const post = async (path, body, headers = {}) => {
  const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }).catch(() => null);
  return res?.ok ? (await res.json()).snapshot ?? null : null;
};

// Each returns the snapshot name, or null when the server refused or is not there.
export const planApi = {
  snapshot: () => post('/api/plan/snapshot', {}),
  replace: (collections) => post('/api/plan/replace', { collections }, { 'x-daybook-confirm': 'REPLACE' }),
};
