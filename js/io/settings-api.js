const request = async (path, init) => {
  const res = await fetch(`/api/settings/${path}`, init);
  if (!res.ok) throw new Error(`Settings request failed (${res.status})`);
  return res.json();
};

export const settingsApi = {
  status: () => request('status'),
  wipe: (kind, token) => request(kind, { method: 'DELETE', headers: { 'x-daybook-confirm': token } }),
};
