const KEY = 'elephants:lista-origen';

export function rememberList(id: string, name: string, path: string) {
  const url = `${path}#c-${encodeURIComponent(id)}`;
  window.history.replaceState(null, '', url);
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ id, name, url }));
  } catch {
    // Browser Back still has the row anchor when storage is disabled.
  }
}

export function listOrigin(id: string) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    if (saved?.id !== id || typeof saved.name !== 'string' || typeof saved.url !== 'string') return;
    const url = new URL(saved.url, window.location.origin);
    if (
      url.origin !== window.location.origin ||
      !/^\/mapa\/(?:departamento\/\d{2}|\d{5})\/contratos$/.test(url.pathname)
    )
      return;
    return { href: url.pathname + url.search + url.hash, label: `Contratos de ${saved.name}` };
  } catch {
    return;
  }
}
