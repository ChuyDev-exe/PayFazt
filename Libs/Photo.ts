// Límites para que la foto quepa en la pantalla y la memoria del ESP32.
export const PHOTO_PX = 240;
export const PHOTO_MAX_BYTES = 100_000;
export const PHOTO_URL_MAX = 2048;

/** Normaliza una foto remota; otros protocolos no se aceptan como imagen. */
export function normalizePhotoUrl(value: string) {
  if (value.length > PHOTO_URL_MAX) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

/** Solo JPG baseline de PHOTO_PX × PHOTO_PX: el ESP32 no decodifica los progresivos. */
export function isDevicePhoto(bytes: Uint8Array) {
  if (bytes.length > PHOTO_MAX_BYTES || bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  // Recorre los segmentos hasta el de dimensiones (SOF): 0xC0 es baseline; los demás son otras variantes.
  for (let i = 2; i + 9 <= bytes.length && bytes[i] === 0xff; i += 2 + view.getUint16(i + 2)) {
    const marker = bytes[i + 1];
    if (marker === 0xc0) return view.getUint16(i + 5) === PHOTO_PX && view.getUint16(i + 7) === PHOTO_PX;
    if (marker > 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return false;
  }
  return false;
}
