import { normalizePhotoUrl, PHOTO_URL_MAX } from "./Photo.ts";

export const MENU_IMPORT_MAX_ROWS = 500;
export const MENU_IMPORT_MAX_BYTES = 750_000;

export type ImportedProduct = {
  name: string;
  description: string;
  priceCents: number;
  photoUrl: string | null;
  /** Igual que las opciones de un platillo: lo que se puede quitar o agregar. */
  options: { name: string; priceCents: number; included: boolean }[];
};

export class MenuImportError extends Error {}

function fail(line: number | null, message: string): never {
  throw new MenuImportError(line === null ? message : `Fila ${line}: ${message}`);
}

/** Lee CSV con comas o punto y coma, incluyendo celdas entre comillas y saltos de línea. */
function readRows(source: string, delimiter: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += char;
      continue;
    }
    if (char === '"' && !cell) quoted = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (quoted) fail(null, "El CSV tiene comillas sin cerrar");
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((value) => value.trim()));
}

function headerName(value: string) {
  return value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s-]+/g, "_");
}

function price(value: string, line: number, decimalComma: boolean) {
  const clean = value.trim().replace(/^\$\s*/, "");
  const normalized = decimalComma ? clean.replace(",", ".") : clean;
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(normalized))
    fail(line, "el precio debe tener hasta dos decimales, por ejemplo 95.00");
  const cents = Math.round(Number(normalized) * 100);
  if (cents < 1 || cents > 10_000_000) fail(line, "el precio debe estar entre 0.01 y 100000");
  return cents;
}

/**
 * Opciones separadas por |: "Sin cebolla" se puede quitar, "Queso +15.00" es un extra con costo
 * y "Salsa verde" un extra gratis. La coma y el punto y coma ya separan columnas.
 */
function options(value: string, line: number, decimalComma: boolean) {
  return value
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const removable = /^sin\s+(.+)$/i.exec(part);
      if (removable) return { name: removable[1].trim(), priceCents: 0, included: true };
      const extra = /^(.+?)\s*\+\s*(\S+)$/.exec(part);
      if (!extra) return { name: part, priceCents: 0, included: false };
      return { name: extra[1].trim(), priceCents: price(extra[2], line, decimalComma), included: false };
    });
}

/** Convierte el archivo en platillos validados y conserva el número de fila para los errores. */
export function parseMenuCsv(input: string): ImportedProduct[] {
  const source = input.replace(/^\uFEFF/, "");
  const firstLine = source.split(/\r?\n/, 1)[0] ?? "";
  const semicolons = (firstLine.match(/;/g) ?? []).length;
  const commas = (firstLine.match(/,/g) ?? []).length;
  const delimiter = semicolons > commas ? ";" : ",";
  const rows = readRows(source, delimiter);
  if (!rows.length) fail(null, "El archivo está vacío");

  const headings = rows[0].map(headerName);
  const column = (...names: string[]) => headings.findIndex((heading) => names.includes(heading));
  const nameColumn = column("nombre", "name", "platillo");
  const priceColumn = column("precio", "price");
  const descriptionColumn = column("descripcion", "description", "descripción");
  const photoColumn = column("imagen", "image", "image_url", "foto", "photo", "url_imagen", "link_imagen");
  const optionsColumn = column("opciones", "options", "ingredientes", "extras");
  if (nameColumn < 0 || priceColumn < 0)
    fail(null, "La primera fila debe incluir las columnas nombre y precio");
  if (new Set(headings).size !== headings.length) fail(null, "El encabezado tiene columnas repetidas");
  if (rows.length - 1 > MENU_IMPORT_MAX_ROWS)
    fail(null, `El archivo tiene más de ${MENU_IMPORT_MAX_ROWS} platillos`);
  if (rows.length === 1) fail(null, "El archivo no tiene platillos debajo del encabezado");

  const names = new Set<string>();
  return rows.slice(1).map((cells, index) => {
    const line = index + 2;
    const name = (cells[nameColumn] ?? "").trim();
    const description = (descriptionColumn < 0 ? "" : cells[descriptionColumn] ?? "").trim();
    if (!name) fail(line, "falta el nombre");
    if (name.length > 60) fail(line, "el nombre no puede pasar de 60 caracteres");
    if (description.length > 200) fail(line, "la descripción no puede pasar de 200 caracteres");
    const key = name.toLocaleLowerCase("es");
    if (names.has(key)) fail(line, `el platillo ${name} está repetido en el archivo`);
    names.add(key);

    const rawPhoto = (photoColumn < 0 ? "" : cells[photoColumn] ?? "").trim();
    let photoUrl: string | null = null;
    if (rawPhoto) {
      if (rawPhoto.length > PHOTO_URL_MAX) fail(line, `el link de la imagen no puede pasar de ${PHOTO_URL_MAX} caracteres`);
      photoUrl = normalizePhotoUrl(rawPhoto);
      if (!photoUrl) fail(line, "la imagen debe ser un link http:// o https:// válido");
    }
    return {
      name,
      description,
      priceCents: price(cells[priceColumn] ?? "", line, delimiter === ";"),
      photoUrl,
      options: optionsColumn < 0 ? [] : options(cells[optionsColumn] ?? "", line, delimiter === ";"),
    };
  });
}
