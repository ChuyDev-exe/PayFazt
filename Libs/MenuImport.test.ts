import assert from "node:assert/strict";
import { test } from "node:test";
import { MenuImportError, parseMenuCsv } from "./MenuImport.ts";

const invalid = (csv: string, message: RegExp) =>
  assert.throws(() => parseMenuCsv(csv), (error) => error instanceof MenuImportError && message.test(error.message));

test("importa CSV con comas, comillas, BOM y fotos externas", () => {
  const products = parseMenuCsv(
    '\uFEFFnombre,precio,descripcion,imagen\r\n"Tacos al pastor",95.50,"Tortilla, carne y ""piña""",https://example.com/tacos.jpg\r\nAgua,35,Sin descripción,\r\n',
  );
  assert.deepEqual(products, [
    {
      name: "Tacos al pastor",
      description: 'Tortilla, carne y "piña"',
      priceCents: 9550,
      photoUrl: "https://example.com/tacos.jpg",
      options: [],
    },
    { name: "Agua", description: "Sin descripción", priceCents: 3500, photoUrl: null, options: [] },
  ]);
});

test("acepta punto y coma y precios con coma decimal", () => {
  const [product] = parseMenuCsv("Nombre;Precio;Descripción;Imagen\nCafé;$42,50;De olla;http://localhost:3000/cafe.png");
  assert.equal(product.priceCents, 4250);
  assert.equal(product.photoUrl, "http://localhost:3000/cafe.png");
});

test("lee ingredientes que se pueden quitar y extras con o sin costo", () => {
  const [taco] = parseMenuCsv('nombre,precio,opciones\nTaco,95,"Sin cebolla | sin piña|Queso +15.50 | Salsa verde"');
  assert.deepEqual(taco.options, [
    { name: "cebolla", priceCents: 0, included: true },
    { name: "piña", priceCents: 0, included: true },
    { name: "Queso", priceCents: 1550, included: false },
    { name: "Salsa verde", priceCents: 0, included: false },
  ]);
  const [cafe] = parseMenuCsv("nombre;precio;opciones\nCafé;42;Leche +$5,50");
  assert.deepEqual(cafe.options, [{ name: "Leche", priceCents: 550, included: false }]);
  invalid("nombre,precio,opciones\nTaco,95,Queso +gratis", /Fila 2: el precio/);
});

test("explica la fila y rechaza datos inválidos", () => {
  invalid("nombre,precio\nTaco,95\nAgua,cero", /Fila 3: el precio/);
  invalid("nombre,precio,imagen\nTaco,95,javascript:alert(1)", /Fila 2: la imagen debe ser un link http/);
  invalid("nombre,precio\nTaco,95\ntaco,100", /Fila 3: el platillo taco está repetido/);
  invalid("nombre,precio\n,95", /Fila 2: falta el nombre/);
  invalid("nombre,precio\nTaco,0", /Fila 2: el precio debe estar entre/);
  invalid("descripcion,precio\nSin nombre,95", /columnas nombre y precio/);
  invalid("nombre,precio\n\"Taco,95", /comillas sin cerrar/);
  invalid("nombre,precio", /no tiene platillos/);
});
