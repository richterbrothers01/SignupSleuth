// Fetch a base64 text asset from public/ (the GitHub snapshot push rejects
// binaries, so the auth mosaic lives as a .b64 text file) and decode it to a
// Blob object URL. Same pattern the xforge portfolio uses for its media.
export async function loadB64Asset(
  file: string,
  mimeType: string,
): Promise<string> {
  const res = await fetch(file, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`asset failed to load: ${file}`);
  const b64 = (await res.text()).replace(/\s/g, "");
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: mimeType }));
}
