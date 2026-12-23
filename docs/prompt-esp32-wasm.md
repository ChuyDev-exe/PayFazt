# Prompt: firmware en WebAssembly para la demo web

Escrito para: el agente que programa el ESP32. Copia desde la línea de abajo.

---

Necesito compilar el firmware a **WebAssembly** para una demo web. La página muestra las dos pantallas, mesa y para llevar, y cualquiera las puede usar desde el navegador. Debe ser **el mismo código de la interfaz** que corre en la placa; solo cambia lo que toca hardware y red. No rompas la compilación del ESP32: todo lo nuevo va bajo `#ifdef __EMSCRIPTEN__`.

## Qué entregar

Cuatro archivos:

| Pantalla | Archivos | `EXPORT_NAME` |
| --- | --- | --- |
| Mesa (rama `main`) | `mesa.js` y `mesa.wasm` | `createQRicoMesa` |
| Para llevar (rama `para-llevar`) | `llevar.js` y `llevar.wasm` | `createQRicoLlevar` |

Si un solo firmware maneja las dos pantallas (decide con `X-Kind`), compílalo dos veces cambiando solo `-o` y `EXPORT_NAME`.

Compila con Emscripten (emsdk `latest`):

```sh
emcc <tus .c> -O2 -sUSE_SDL=2 -sMODULARIZE=1 -sEXPORT_NAME=createQRicoMesa \
  -sENVIRONMENT=web -sALLOW_MEMORY_GROWTH=1 \
  -sEXPORTED_FUNCTIONS=_main,_qrico_http_done,_free -o mesa.js
```

- **Sin hilos** (`-pthread`) y **sin `-sASYNCIFY`**: la página no tiene los encabezados que exigen los hilos, y una espera bloqueante congela la pantalla.
- Fuentes, imágenes y GIF van compilados dentro, igual que en la placa.

## Cómo la carga la página

```js
await createQRicoMesa({
  canvas,                                  // <canvas width="800" height="480">, escalado con CSS
  qrico: { kind: "mesa", request },      // "llevar" en la otra pantalla
  locateFile: (file) => "/demo/" + file,
});
```

Las dos pantallas viven en la misma página, cada una con su propia instancia y su propio canvas. Por eso no uses ids fijos del DOM ni variables globales de JavaScript.

## Pantalla y toque

- Usa el driver SDL de la librería de interfaz (en LVGL, `lv_sdl_window_create(800, 480)` y `lv_sdl_mouse_create()`), con su ciclo en `emscripten_set_main_loop`. El toque llega como clic o toque del mouse.
- El canvas puede estar escalado con CSS. SDL ya convierte las coordenadas: no uses el tamaño CSS.
- **Obligatorio antes de `SDL_Init`.** SDL escucha el mouse en `#canvas`, y en esta página ningún canvas tiene ese id:

```c
EM_ASM({ specialHTMLTargets["#canvas"] = Module.canvas; });
```

## Red: un puente en vez de HTTP

En la web no hay WiFi ni HTTPS. Cada petición va a la página, que contesta como el servidor real: **mismas rutas, mismos JSON y mismos códigos** que en la placa. Copia este archivo tal cual:

```c
#include <emscripten.h>
#include <stdlib.h>

EM_JS_DEPS(qrico, "$UTF8ToString,$stringToNewUTF8,$specialHTMLTargets");

// Empieza una petición y regresa de inmediato. La respuesta llega después a qrico_http_done con el mismo id.
// path es la ruta con su consulta, sin host: "/api/device/order?v=ab12". body es el JSON en texto, o NULL.
EM_JS(void, qrico_http_start, (int id, const char *method, const char *path, const char *body), {
  Module.qrico.request(UTF8ToString(method), UTF8ToString(path), body ? UTF8ToString(body) : null).then((r) => {
    const headers = Object.entries(r.headers).map(([k, v]) => k + ": " + v).join("\n");
    _qrico_http_done(id, r.status, stringToNewUTF8(r.body), stringToNewUTF8(headers));
  });
});

// "mesa" o "llevar". Libéralo con free().
EM_JS(char *, qrico_kind, (void), { return stringToNewUTF8(Module.qrico.kind); });

// La escribes tú. body y headers son tuyos: libéralos con free().
// headers trae "nombre: valor" por línea, con el nombre en minúsculas: "x-version: 3fa1c2d9\nx-kind: mesa".
EMSCRIPTEN_KEEPALIVE void qrico_http_done(int id, int status, char *body, char *headers);
```

- Conecta `qrico_http_start` y `qrico_http_done` a tu capa HTTP: la tarea de red de la placa pasa a ser esta llamada con su respuesta.
- **Nunca esperes en un ciclo** a que llegue la respuesta. En la web solo hay un hilo y la pantalla se congelaría. La respuesta siempre llega en un ciclo posterior de `emscripten_set_main_loop`.
- El long-poll de `GET /api/device/order?v=` funciona igual y tarda hasta 25 s, así que también va por este puente. Una sola petición de long-poll a la vez, como en la placa.
- No hace falta `Authorization`; si lo mandas, se ignora.

## Lo que cambia en la demo

- **Vinculación:** `POST /api/device/pair` devuelve un código, y el primer `GET /api/device/order` ya responde 200. Muestra "Dispositivo vinculado" y entra.
- **Token:** guárdalo en memoria, no en NVS. Cada vez que se abre la página empieza de cero.
- **QR:** pide `GET /api/device/qr` como siempre. Viene un QR de prueba que no se puede pagar; píntalo igual.
- **Fotos:** `photo` viene `null`. Muestra tu imagen de reemplazo.
- **Cobros:** el pago, el efectivo, "Listo para recoger" y "Ya lo recogió" los hace el visitante con botones de la página. Tú solo los recibes por el long-poll, como en la placa.
- **Hardware:** convierte en funciones vacías WiFi, NTP, red de respaldo, OTA, NVS, brillo, sueño profundo y `X-Restart`. "Apagar la pantalla" es pintarla de negro, y tocarla la despierta.

## Prueba local

Prueba con esta página mínima. Sirve los archivos por HTTP (`npx serve .`); abiertos directo desde el disco no cargan.

```html
<canvas id="c" width="800" height="480" style="width:600px"></canvas>
<script src="mesa.js"></script>
<script>
  let order = null, version = 0;
  const menu = [{ id: 1, name: "Taco", description: "", priceCents: 2550, options: [], optionDetails: [], stock: null, available: true, photo: null }];
  const reply = (status, body, headers = {}) => ({ status, body: JSON.stringify(body), headers: { "content-type": "application/json", ...headers } });
  async function request(method, path, body) {
    console.log(method, path, body);
    if (path === "/api/device/pair") return reply(200, { code: "1234", token: "demo", expiresIn: 600 });
    if (path === "/api/device/menu") return reply(200, menu);
    if (path.startsWith("/api/device/order") && method === "GET") {
      if (path.includes("?v=" + version)) await new Promise((r) => setTimeout(r, 25000));
      return reply(200, order, { "x-version": String(version), "x-menu": "1", "x-kind": "mesa" });
    }
    if (path === "/api/device/items") {
      order ??= { id: 1, table: "Mesa 1", status: "open", paidAt: null, items: [], paid: [], subtotalCents: 0, discountCents: 0, discountLeftCents: 0, totalCents: 0, paidCents: 0, tipCents: 0, overpaidCents: 0 };
      order.items.push({ id: order.items.length + 1, productId: 1, name: "Taco", priceCents: 2550, options: [], optionDetails: [], quantity: 1, unpaid: 1, ordered: false, delivered: false });
      order.totalCents = order.subtotalCents = order.items.length * 2550; version++;
      return reply(200, order);
    }
    return reply(404, { error: "No existe en esta prueba" });
  }
  createQRicoMesa({ canvas: document.getElementById("c"), qrico: { kind: "mesa", request } });
</script>
```

## Cómo voy a revisarlo

1. Abro la demo con tus archivos, en computadora y en un celular.
2. Las dos pantallas arrancan, se ven como en la placa y responden al toque en el lugar correcto, aun con el canvas escalado.
3. **Mesa:** pedir con opciones, ordenar, dividir la cuenta con propina y llegar al QR. Al pagarlo desde la página aparece el Ticket. También cancelar el QR y pagar en efectivo.
4. **Para llevar:** pagar con el celular, ver "Listo para recoger", agregar un extra, terminar y volver con "Agregar a mi pedido".
5. Mientras el long-poll espera, la pantalla sigue respondiendo.
6. En la consola del navegador no hay errores.
