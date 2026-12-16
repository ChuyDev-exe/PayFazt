# Prompt: firmware de la pantalla para llevar

Escrito para: el agente que programa el ESP32. Copia desde la línea de abajo.

---

Necesito un firmware nuevo para una **pantalla para llevar**. Es una pantalla, no una mesa: cada cliente que llega hace ahí su pedido, lo paga y se va. Mientras lo preparan puede volver y agregar más platillos; solo paga el extra.

Parte del firmware de mesa que ya está en la rama `main`, y trabaja en una rama nueva, `para-llevar`. Reutiliza lo que ya funciona: red, https, vinculación con código, menú con fotos y opciones, dibujo del QR, long-poll y ahorro de energía. Sin Arduino.

Servidor: `https://pay-fazt.vercel.app`. Todas las rutas llevan `Authorization: Bearer <token>`. Los montos vienen en centavos. Los errores responden `{"error": "..."}`: muestra ese texto tal cual.

## Lo que ya hace el servidor

Todo está probado; no hace falta cambiar nada del lado del servidor.

- **Vinculación:** igual que la mesa (`POST /api/device/pair`). En el panel, el personal escribe el código en "Vincular pantalla" y elige "Para llevar (sin mesa)".
- **Tipo de pantalla:** `GET /api/device/order` responde con el encabezado `X-Kind: llevar`. Si llega `X-Kind: mesa`, muestra: "Esta pantalla está vinculada a una mesa. Desvincúlala en el panel y vincúlala otra vez como Para llevar".
- **Pedido actual:** `GET /api/device/order?v=<X-Version>` funciona igual que en la mesa: long-poll de hasta 25 s y los encabezados `X-Version`, `X-Menu` y `X-Restart`.
  - Si responde `null`, nadie está pidiendo: muestra el menú vacío.
- **Agregar:** `POST /api/device/items` con `{"productId", "quantity", "options"}`. El primer platillo abre un pedido nuevo. Su `id` es el **número de orden**.
- **Cambiar o quitar:** `PATCH /api/device/items/:id` con `{"quantity", "options"}`. Con cantidad 0 se quita. Solo funciona en renglones con `"ordered": false`. Un renglón con `"ordered": true` ya está pagado y responde 409.
- **Para llevar no hay botón "Ordenar":** pagar es ordenar. No llames `POST /api/device/order`.
- **Pagar:** `POST /api/device/payments`. El celular es obligatorio: 10 dígitos, que tú validas antes de enviar. Hay tres formas:
  - `{"phone": "5512345678"}`: QR en la pantalla. Pinta `GET /api/device/qr`, que devuelve filas de texto con `1` negro y `0` blanco.
  - `{"phone": "5512345678", "method": "celular"}`: el cobro de CoDi llega a la app del banco del cliente. En la pantalla no hay QR (`pending.qrString` es `null`).
  - `{"phone": "5512345678", "method": "efectivo"}`: el cliente paga en caja y el personal lo confirma.
- **Cobrar solo lo que falta:** cada cobro cubre únicamente lo que falta pagar, así que el extra se cobra sin contar lo ya pagado.
- **Cancelar el cobro:** `DELETE /api/device/payments`.
- **QR de seguimiento:** `GET /api/device/qr?seguimiento` devuelve, en el mismo formato de filas, el QR de una página pública. Ahí el cliente ve desde su celular su número de orden y el avance, que se actualiza solo.
- **Terminar:** `DELETE /api/device/takeout` deja la pantalla libre para el siguiente cliente.
  - Lo que el cliente no pagó se quita solo.
  - Si quedó un cobro al celular en curso, se respeta, porque todavía lo puede pagar.
- **Agregar a mi pedido:** `POST /api/device/takeout` con `{"number": 12, "phone": "5512345678"}`. Vuelve a abrir un pedido que ya se pagó. Si el número o el celular no coinciden, responde 404 con el mensaje que debes mostrar.

Estado del pedido (`status`):

| status | Qué significa | Pantalla |
| --- | --- | --- |
| `open` | Eligiendo | Menú y carrito |
| `paying` | Hay un cobro en curso | Pago |
| `preparing` | Pagado; la cocina lo prepara | Confirmación |
| `ready` | Listo para recoger | Confirmación, con aviso grande |
| `delivered` | Ya lo recogió | Gracias, y luego Terminar |
| `cancelled` | El personal lo canceló | Vuelve al inicio |

Campos útiles del pedido:

- `id`: el número de orden.
- `items[]`: `name`, `quantity`, `options`, `priceCents`, `ordered` y `unpaid`.
- `totalCents` y `paidCents`.
- `pending`: `{method, amountCents, qrString}`.

## Pantallas

1. **Inicio / Menú.** Los platillos del menú y un botón visible **"Agregar a mi pedido"**. Tocar un platillo lo agrega, igual que en la mesa.
2. **Carrito.** Separa los renglones en dos grupos:
   - **"Ya pagado"** (`ordered: true`): sin −, + ni quitar.
   - **"Por pagar"** (`ordered: false`): se pueden editar.

   Abajo, el total por pagar y el botón **"Pagar"**, que solo se activa si hay algo por pagar.
3. **Celular.** Un teclado numérico para 10 dígitos. Recuerda el número mientras atiendes a este cliente, para no pedirlo otra vez al pagar un extra. Ofrece tres botones:
   - **"Pagar aquí con QR"**
   - **"Mandar el cobro a mi celular"**
   - **"Pagar en caja"**
4. **Pago.**
   - Arriba, grande: **"Orden #<id>"**.
   - Debajo, la lista de lo que se paga y el monto `pending.amountCents`.
   - Con QR: pinta el QR a 4 px por cuadro (unos 340 px).
   - Al celular: "Abre la app de tu banco: te llegó el cobro de $X".
   - En caja: "Pasa a caja a pagar $X con tu número de orden".
   - Botón **"Cancelar"**: con QR o cobro al celular abre una ventana con **Pagar en efectivo**, **Volver a mi pedido** y **Seguir con el QR**.
     - **Volver a mi pedido** llama `DELETE /api/device/payments` y vuelve al carrito.
     - **Pagar en efectivo** llama `DELETE /api/device/payments`. Si la respuesta no trae un pago nuevo, llama `POST /api/device/payments` con `{"phone", "method": "efectivo"}`.
     - En caja, Cancelar solo hace el `DELETE` y vuelve al carrito.
   - El long-poll avisa cuando se paga.
5. **Confirmación** (`preparing` o `ready`).
   - Muy grande: **"Orden #<id>"**.
   - El mensaje: "Ya estamos preparando tu pedido", o "¡Listo! Pasa a recogerlo" si llega `ready`.
   - El QR de seguimiento, con el texto "Escanea para ver tu pedido en tu celular".
   - Dos botones:
     - **"Agregar más platillos"**: vuelve al menú sobre el mismo pedido. El extra aparece en "Por pagar".
     - **"Terminar"**: llama `DELETE /api/device/takeout` y vuelve al inicio.
6. **Agregar a mi pedido.** Un teclado para el número de orden y otro para el celular. Envía `POST /api/device/takeout`. Si responde bien, ve al menú con ese pedido.

## Reglas para que la pantalla no se quede con el pedido de otro cliente

- **En Confirmación:** si nadie toca la pantalla en 45 s, llama `DELETE /api/device/takeout` solo y vuelve al inicio.
- **En Menú, Carrito o Celular con algo en el carrito:** si nadie toca en 2 minutos, muestra "¿Sigues ahí?" durante 15 s. Si nadie responde, llama `DELETE /api/device/takeout`.
- **En Pago:** si nadie toca en 3 minutos, llama `DELETE /api/device/takeout`. Un cobro al celular sigue siendo válido aunque el cliente se vaya.
- **Con `delivered` o `cancelled`:** muestra el mensaje 5 s y luego llama `DELETE /api/device/takeout`.
- **Ahorro de energía:** atenúa la pantalla cuando está en el inicio y sin uso, igual que en la mesa. Al tocarla, se enciende de inmediato, sin pantalla de carga.

## Prueba en la placa

1. **Pagar con QR.** Agrega 2 platillos, toca Pagar, escribe el celular y elige QR.
   - Debe aparecer "Orden #N" con el QR.
   - Paga con tu app del banco. En segundos cambia a Confirmación con el QR de seguimiento.
2. **Seguimiento.** Escanea el QR de seguimiento con el celular: ves tu orden "En preparación".
3. **Agregar un extra.** Toca "Agregar más platillos" y agrega uno.
   - Lo pagado aparece bloqueado.
   - Al pagar, el monto es solo el del extra.
   - Elige "Mandar el cobro a mi celular". Debe llegarte el cobro en la app del banco.
4. **Terminar.** Toca Terminar: la pantalla vuelve al inicio vacía.
5. **Volver al pedido.** Toca "Agregar a mi pedido" y escribe el número de orden y el celular. Vuelve a tu pedido.
   - Con un celular equivocado, muestra el error del servidor.
6. **Listo para recoger.** En el panel, en Salón → Para llevar, toca "Listo para recoger". La pantalla y la página del celular dicen "Listo".
7. **Abandono.** Deja el carrito sin tocar 2 minutos: aparece "¿Sigues ahí?" y luego la pantalla se vacía sola.
