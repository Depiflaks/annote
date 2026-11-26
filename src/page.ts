export function previewFrom(url: URL) {
  const params = new URLSearchParams(url.hash.slice(1));
  const id = params.get("annote");
  const token = params.get("annote-token");
  if (!id && !token) return null;
  return { id, token, hash: params.get("annote-route") || "" };
}

export function pageAddress(value: string) {
  try {
    const url = new URL(value);
    const hash = previewFrom(url)?.hash ?? url.hash;
    return { origin: url.origin, path: url.pathname + url.search + hash };
  } catch {
    return null;
  }
}
