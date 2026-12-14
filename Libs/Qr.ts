import qrcode from "qrcode-generator";

const MARGIN = 4;

/**
 * Dibuja el QR como filas de "1" (negro) y "0" (blanco), con su margen blanco.
 * Usa corrección baja: el de CoDi es muy denso y así los cuadros salen más grandes en pantalla.
 */
export function qrRows(text: string) {
  const qr = qrcode(0, "L");
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  const inside = (n: number) => n >= 0 && n < size;
  const line = Array.from({ length: size + 2 * MARGIN }, (_, i) => i - MARGIN);
  return line.map((y) => line.map((x) => (inside(x) && inside(y) && qr.isDark(y, x) ? "1" : "0")).join(""));
}
