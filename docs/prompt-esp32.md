# Tarea: terminal de mesa para restaurante en ESP32

Construye el programa completo de un ESP32 con pantalla táctil que va en cada mesa de un restaurante: interfaz, lógica y comunicación con el servidor.

La pantalla duerme hasta que alguien la toca o el personal asigna la mesa. El comensal ve el menú, arma su pedido, lo ordena, pide la cuenta (todo junto o dividida), elige propina, paga escaneando un QR de CoDi que aparece en la pantalla y al final ve su ticket. Cuando todo queda pagado, la pantalla vuelve a dormir.

El servidor **ya existe y funciona**. No lo modifiques ni inventes rutas: usa solo las de este documento. Si una respuesta real no coincide con lo que dice aquí, avísame.

## 1. Antes de escribir código

Revisa el proyecto y dime en pocas líneas qué encontraste:

- Framework y lenguaje (ESP-IDF, Rust, MicroPython, Zephyr, etc.).
- Librería de interfaz (LVGL, Slint, u otra).
- Placa, resolución, controlador de pantalla y de táctil, cantidad de PSRAM.
- Qué ya funciona: pantalla, táctil, WiFi, HTTP, JSON.

Después continúa **con lo que el proyecto ya usa**. No cambies de framework ni de librería de interfaz, y reutiliza su estructura, sus controladores y su forma de nombrar.

- **No uses Arduino:** ni su core, ni Arduino como componente de ESP-IDF, ni librerías que dependan de él. Si el proyecto está hecho en Arduino, detente y pregúntame.
- Si el proyecto está vacío, usa ESP-IDF con LVGL.
- La pantalla esperada es táctil de 800×480 en un ESP32-S3. Si el proyecto tiene otra, adapta el diseño a esa.
- No adivines pines ni controladores. Si faltan, pregúntame el modelo exacto de la placa.

## 2. Reglas que no se pueden romper

1. El ESP32 **solo habla con el servidor POS**. Nunca llama a la API de CoDi ni de pey.
2. **El servidor manda.** No calcules ni guardes el estado del pedido por tu cuenta: cada respuesta trae el pedido completo y con ella se redibuja la pantalla.
3. **Nunca des un pago por hecho.** Un pago existe solo cuando el servidor lo dice.
4. El dinero son **enteros en centavos**. No uses punto flotante. Muestra `$1,234.50`.
5. La red **no bloquea la interfaz**: peticiones en una tarea aparte y cambios de pantalla solo desde el hilo de la interfaz.
6. **El mismo programa sirve para todos los dispositivos.** No pongas el token ni el número de mesa en el código.

## 3. Configuración

En el mecanismo de configuración que ya use el proyecto, fuera del control de versiones:

- Lista de redes WiFi en orden de preferencia: la principal y, opcional, una de respaldo. De cada una: nombre, contraseña y URL del servidor en esa red.
- La URL del servidor es la de Vercel, por ejemplo `https://tu-proyecto.vercel.app`: siempre `https`. Valida el certificado con el paquete de certificados raíz del framework (en ESP-IDF, `esp_crt_bundle_attach`); no desactives la validación. Para pruebas en la red local también acepta una URL `http://`.

## 4. API del servidor

Todas las peticiones llevan `Authorization: Bearer <token>`, excepto `pair` y las fotos. Si hay cuerpo, agrega `Content-Type: application/json`.

| Método | Ruta | Cuerpo | Respuesta |
| --- | --- | --- | --- |
| POST | `/api/device/pair` | | Código y token nuevos |
| GET | `/api/device/menu` | | Lista de platillos |
| GET | `/api/device/order?v=` | | Pedido, o `null` si la mesa nunca se ha usado o se canceló su cuenta. Con `v` espera cambios (sección 8) |
| POST | `/api/device/order` | | Ordena lo que se agregó. Responde el pedido |
| POST | `/api/device/items` | `{"productId": 1, "quantity": 2, "options": ["Sin cebolla"]}` | Pedido |
| PATCH | `/api/device/items/:id` | `{"quantity": 3, "options": []}` | Pedido |
| POST | `/api/device/payments` | `{"tipPercent": 10}` o con `items` | Pedido, con `pending` |
| POST | `/api/device/payments` | lo mismo, más `"method": "efectivo"` | Pedido, con `pending` |
| DELETE | `/api/device/payments` | | Pedido |
| GET | `/api/device/qr` | | El QR por pagar, en texto |
| GET | la ruta que viene en `photo` | | JPG |

Éxito es siempre `200`.

### Código y token

```json
{ "code": "4439", "token": "f2f75f03-3fe8-4d3f-9335-0bacc60ed12d", "expiresIn": 600 }
```

### Menú

```json
[
  {
    "id": 1,
    "name": "Tacos al pastor",
    "description": "Tortilla de maíz, carne al pastor, piña",
    "priceCents": 2550,
    "options": ["Sin cebolla", "Sin piña", "Queso"],
    "optionDetails": [
      { "name": "cebolla", "priceCents": 0, "included": true },
      { "name": "piña", "priceCents": 0, "included": true },
      { "name": "Queso", "priceCents": 1500, "included": false }
    ],
    "stock": 8,
    "available": true,
    "photo": "/api/photos/1?v=1796837186048"
  }
]
```

- `description`: qué lleva. Puede venir vacía.
- `options`: modificaciones que el comensal puede elegir. Puede venir vacía. Son los textos exactos que se mandan al pedir.
- `optionDetails`: el detalle de cada opción, **en el mismo orden** que `options`. `priceCents` es lo que suma a cada unidad (0 si no cuesta). `included: true` es un ingrediente que ya trae el platillo: su texto en `options` es "Sin …" y elegirlo lo quita, sin descuento.
- `stock`: cuántos quedan. `null` es sin límite.
- `available`: `false` cuando se agotó.
- `photo`: ruta relativa a la URL del servidor, o `null`.

### Pedido

```json
{
  "id": 12,
  "table": "Mesa 4",
  "paidAt": null,
  "status": "paying",
  "items": [
    {
      "id": 18,
      "productId": 1,
      "name": "Tacos al pastor",
      "priceCents": 4050,
      "options": ["Sin piña", "Queso"],
      "optionDetails": [
        { "name": "piña", "priceCents": 0, "included": true },
        { "name": "Queso", "priceCents": 1500, "included": false }
      ],
      "quantity": 3,
      "unpaid": 1,
      "ordered": true,
      "delivered": false
    }
  ],
  "paid": [{ "id": 7, "method": "codi", "status": "paid", "baseCents": 8100, "tipCents": 810, "createdAt": 1796834062355, "qrString": "..." }],
  "subtotalCents": 12150,
  "discountCents": 0,
  "discountLeftCents": 0,
  "totalCents": 12150,
  "paidCents": 8100,
  "tipCents": 810,
  "overpaidCents": 0,
  "pending": { "id": 8, "method": "codi", "amountCents": 4050, "qrString": "{\"TYP\":1,\"IDC\":\"AB12\"}" }
}
```

- `status`: `open` (se puede agregar), `paying` (ya se pidió la cuenta, no se puede agregar) o `paid` (pagado por completo).
- `items` viene vacío cuando el personal acaba de asignar la mesa.
- `items[].priceCents`: precio de una unidad, **ya con sus extras**: no los sumes otra vez. `items[].optionDetails` es lo que eligió el comensal, con el precio que se le cobró. `items[].unpaid`: unidades que ningún pago cubre todavía. `items[].ordered`: `true` si ya se ordenó; ese renglón **ya no se puede cambiar ni quitar**. `items[].delivered`: `true` si el personal ya lo llevó a la mesa.
- `subtotalCents`: el consumo sin descuento. `discountCents`: el descuento que aplicó el personal, 0 si no hay. `totalCents`: lo que se cobra, ya con el descuento.
- `discountLeftCents`: el descuento que falta repartir entre los platillos sin pagar. Con `bruto` = suma de `priceCents × unpaid` de todos los renglones y `g` = suma de los platillos que elige un comensal, él paga `g - (discountLeftCents × g + bruto / 2) / bruto`, con división entera de 64 bits (0 si `bruto` es 0). Al pagar todo lo que falta, `g` es `bruto`.
- `paid`: pagos confirmados. `paidCents` es lo pagado sin propina y `tipCents` la propina acumulada.
- `pending`: el cobro que espera pago. **Solo existe mientras hay uno**; si no, la clave no viene. `method` es `codi` (hay un QR) o `efectivo` (espera a que el personal lo cobre, y `qrString` es `null`).
- `paidAt` y `createdAt` son milisegundos: no caben en 32 bits.

### Editar el pedido

- `POST items` abre el pedido si la mesa no tiene uno. `quantity` (1 a 99) y `options` son opcionales. Si ya hay uno igual con las mismas opciones, suma la cantidad.
- `PATCH items/:id` usa el `id` del renglón, no el del platillo. `quantity` de 0 a 99; con 0 se elimina. Si no mandas `options`, conserva las que tenía: para cambiar solo la cantidad, no las mandes.
- En ambos, `options` solo acepta textos que estén en las opciones actuales de ese platillo.

### Ordenar

`POST /api/device/order`, sin cuerpo, ordena todo lo que se agregó.

- Lo que se agrega llega con `ordered: false`: el comensal lo puede cambiar o quitar.
- Al ordenar pasa a `ordered: true`. Desde ahí `PATCH` responde `409` y solo el personal lo cambia, desde su panel.
- Después se puede seguir agregando. Si pide más de lo mismo, llega como un renglón nuevo con `ordered: false`, que también hay que ordenar.
- No se puede pagar si queda algo sin ordenar: `POST payments` responde `409`.

### Generar el QR

- **Todo junto:** `{"tipPercent": 10}`. Cobra todo lo que falte.
- **Un comensal:** `{"tipPercent": 15, "items": [{"itemId": 18, "quantity": 2}]}`. `itemId` es el `id` del renglón y `quantity` va de 1 a su `unpaid`.
- `tipPercent` es un entero de 0 a 100.
- Puede tardar hasta 15 segundos.
- Solo puede haber un QR a la vez. Vence a los 10 minutos.

`GET qr` devuelve el QR **ya armado** como texto: una línea por fila, separadas por `\n`, donde cada `1` es un cuadro negro y cada `0` uno blanco. Es cuadrado, mide unas 85 filas y **ya incluye el margen blanco**. Responde `404` si no hay QR por pagar.

### Pagar en efectivo

Si pey no responde, no se puede generar el QR y `POST payments` responde `502`. Entonces el comensal puede pagar en efectivo: manda **el mismo cuerpo** más `"method": "efectivo"`.

```json
{ "tipPercent": 10, "method": "efectivo" }
```

El pedido llega con `pending.method: "efectivo"`. Cuando el personal confirma en su panel que recibió el dinero, `pending` desaparece y el pago aparece en `paid`. No vence.

### Cancelar

`DELETE payments` cancela el QR o el cobro en efectivo. Si ya se había pagado, no lo cancela y la respuesta trae el pago.

### Errores

Responden `{"error": "mensaje en español"}`. Muéstrale ese mensaje al comensal.

| Código | Qué significa | Qué hacer |
| --- | --- | --- |
| 401 | Token inválido | Borrar el token y vincular de nuevo (sección 5) |
| 404, 409, 422 | El dato cambió o no es válido (por ejemplo, se agotó) | Mostrar el mensaje y volver a pedir menú y pedido |
| 429 | Demasiados dispositivos esperando | Reintentar en 10 segundos |
| 502 | No se pudo generar el QR | Ofrecer pago en efectivo (sección 7, Propina) |
| 500 | Falló el servidor | Mostrar el mensaje y dejar reintentar |

## 5. Encendido y vinculación

1. Conecta al WiFi (sección 8, Red de respaldo). Mientras tanto muestra "Conectando…". Reintenta sin límite.
2. Si hay un token guardado en memoria no volátil (NVS o equivalente), pide menú y pedido y entra a la aplicación.
3. Si no hay token:
   1. `POST /api/device/pair`, sin token.
   2. Muestra `code` muy grande, con el texto "Pide al personal que vincule este dispositivo".
   3. Cada 3 segundos haz `GET /api/device/order` con el token recibido. Con `401` sigue esperando; con `200` guarda el token, muestra "Dispositivo vinculado" 3 segundos y entra.
   4. Si pasan `expiresIn` segundos, vuelve al paso 1.
4. Si ya vinculado cualquier petición responde `401`, borra el token guardado y repite el paso 3. Un error de red **no** borra el token.

## 6. Qué pantalla toca

Cada vez que llegue un pedido, decide así, en este orden:

| Pedido recibido | Pantalla |
| --- | --- |
| `null` | Dormida, o Menú con el pedido vacío si la tocaron |
| `status: "paid"` con `items`, si desde que despertó viste ese mismo `id` sin pagar | Ticket, una sola vez; al terminar, Dormida |
| `status: "paid"` en cualquier otro caso | Igual que `null`: es de un cliente anterior, no muestres sus platillos |
| Trae `pending` con `method: "codi"` | QR |
| Trae `pending` con `method: "efectivo"` | Efectivo |
| `status: "paying"` sin `pending` | Cuenta, para pagar lo que falta |
| `status: "open"` | La que esté viendo el comensal (Menú al despertar) |

Con esta regla, si el ESP32 se reinicia a media cuenta, vuelve al lugar correcto.

Si el pedido no cambió, no redibujes ni pierdas lo que el comensal está eligiendo.

## 7. Pantallas

Textos en español de México. Botones de al menos 56 px de alto, buen contraste y letra legible a 60 cm. Diseño limpio y consistente entre pantallas.

**La fuente debe incluir** `á é í ó ú ü ñ Á É Í Ó Ú Ñ ¿ ¡ $ ×`. Muchas fuentes integradas no los traen y salen cuadros: verifícalo.

### Dormida

Hay comida si el pedido es `open` o `paying` y `items` no está vacío. **Con comida la pantalla nunca se apaga sola.** Sin comida, se apaga a los 60 segundos sin que la toquen, en cualquier pantalla menos vinculación, o al terminar el Ticket.

- Se enciende cuando la tocan, cuando el personal asigna la mesa (llega un pedido `open` con otro `id`) o cuando aparece comida en el pedido. El toque que la enciende no presiona ningún botón.
- **Encender es inmediato y sin pantalla de carga:** dormida conserva en memoria el menú, las fotos y las pantallas ya creadas, y sigue conectada. Solo dibuja Menú y enciende la luz; no espera ninguna respuesta. "Conectando…" aparece únicamente al conectar el dispositivo a la corriente.
- Una mesa sin asignar también puede pedir: el primer platillo abre su pedido.
- Al apagarse, olvida lo que eligió el comensal y vuelve a Menú.
- Luz de fondo apagada y sin dibujar nada: detén animaciones y refrescos de la interfaz. El táctil sigue activo.
- **No uses deep sleep, no reinicies ni apagues el WiFi.** Usa el ahorro de energía del WiFi (modem sleep) y baja la frecuencia del procesador si el framework lo permite.
- Sigue esperando cambios del pedido (sección 8).
- Si se pierde la red, sigue dormida y reconecta en silencio. Si la tocan sin red, muestra el menú guardado con el aviso "Sin conexión".
- Si responde `401`, despierta y muestra el código de vinculación. `X-Restart` funciona igual que despierta.

### Menú
- A la izquierda (unos 2/3), tarjetas de platillos con foto, nombre y precio. Se desplaza hacia abajo.
- Si `available` es `false`: tarjeta atenuada, letrero "Agotado" y sin respuesta al toque.
- Sin foto: un recuadro con la inicial del platillo.
- A la derecha, "Tu pedido": renglones con nombre, opciones (los extras con su precio, `Queso +$15.00`), cantidad con botones `−` y `+`, importe y botón para eliminar. Abajo, total y un botón grande:
  - Si hay algún renglón con `ordered: false`: **Ordenar**. Pregunta antes "¿Ordenar? Ya no podrás cambiar ni quitar estos platillos", con **Ordenar** y **Seguir eligiendo**. Al confirmar manda `POST /api/device/order`.
  - Si todo está ordenado: **Pedir la cuenta**. Deshabilitado si el pedido está vacío.
- Al tocar una tarjeta se abre **Platillo**. Al tocar un renglón sin ordenar también, para modificarlo.
- Un renglón con `ordered: true` dice "Ordenado" (o "Entregado" si `delivered: true`), sin `−`, `+` ni eliminar, y no responde al toque. Separa visualmente lo ordenado de lo que falta por ordenar.
- Siempre se pueden agregar más platillos: aparece otra vez **Ordenar**.

### Platillo
- Foto grande, nombre, qué lleva y precio.
- Opciones como casillas, con el texto de `options`. Si su `priceCents` es mayor a 0, agrega el precio: `Queso +$15.00`. Selector de cantidad, sin pasar de `stock` ni de 99.
- Botón **Agregar $X**, donde X = (precio del platillo + extras marcados) × cantidad y cambia al marcar, o **Guardar cambios** si se abrió desde un renglón.

### Cuenta
- Resumen con lo que falta por pagar. Si `discountCents` es mayor a 0, un renglón **Descuento −$X** antes del total.
- Si hay algún renglón con `ordered: false`, muestra **Ordenar** en lugar de los botones de pago.
- Dos botones grandes: **Todo junto** y **Dividir cuenta**.
- Con `status: "open"`, botón para volver al menú. Con `paying` no, porque ya hubo un pago; el primer botón dice **Pagar todo lo que falta**.

### Dividir cuenta
- Título "¿Qué vas a pagar tú?".
- Solo renglones con `unpaid` mayor a 0, con `−` y `+` entre 0 y `unpaid`. Todos empiezan en 0.
- Subtotal, ya con su parte del descuento (sección 4), y botón **Continuar**, deshabilitado en 0.

### Propina
- Botones 0 %, 10 %, 15 % y 20 %, cada uno con su importe. Ninguno elegido de entrada.
- Total a pagar y botón **Generar QR**. Mientras responde, muestra "Generando QR…" e impide tocar otra vez.
- Si responde `502`, avisa: "No se puede generar el QR. Paga en efectivo.", con dos botones: **Pagar en efectivo** e **Intentar otra vez**. Pagar en efectivo repite la petición con los mismos platillos y propina, más `"method": "efectivo"`.

### QR
- **No generes el QR en el ESP32.** Al entrar a esta pantalla pide `GET /api/device/qr` y pinta cada carácter como un cuadro: `1` negro puro, `0` blanco puro. No uses la librería de QR ni `pending.qrString`.
- El QR es muy denso, así que el tamaño importa: cada cuadro mide **4 px**, siempre un número entero. Con 85 filas son 340 px en total. Con menos de 4 px puede dejar de leerse.
- Sin suavizado, escalado, transparencia ni esquinas redondeadas. Nada encima del QR. Brillo al máximo.
- Si cambia `pending.qrString`, es otro QR: vuelve a pedirlo.
- Al lado: monto (`pending.amountCents`), "Escanea con la app de tu banco", "Esperando pago…" y botón **Cancelar**.
- Sigue esperando cambios del pedido (sección 8). Con cada respuesta:

| Respuesta | Qué hacer |
| --- | --- |
| Trae `pending` | Seguir esperando |
| `status: "paid"` | "¡Pago recibido!" y pasar a Ticket |
| Sin `pending` y `paid` creció | "¡Pago recibido!" y pasar a Cuenta, para el siguiente comensal |
| Sin `pending` y `paid` igual | "El QR venció" y volver a Cuenta |
| Falla la red | Seguir mostrando el QR, avisar "Sin conexión" y reintentar |

- **Cancelar** abre una ventana con **Pagar en efectivo**, **Volver a mi cuenta** y **Seguir con el QR**.
  - **Volver a mi cuenta** hace `DELETE payments` y decide con la misma tabla, pero con "QR cancelado" en lugar de "El QR venció".
  - **Pagar en efectivo** hace `DELETE payments`. Si la respuesta no trae un pago nuevo, repite el `POST payments` con los mismos platillos y propina, más `"method": "efectivo"`. Si la placa se reinició y ya no los recuerda, no muestra este botón.

### Efectivo
- Monto grande (`pending.amountCents`), "Un mesero vendrá a cobrarte", "Esperando confirmación…" y botón **Cancelar**.
- El comensal no puede confirmar el pago: solo el personal, desde su panel.
- Sigue esperando cambios del pedido (sección 8) y decide con la misma tabla de la pantalla QR, pero con "Cobro cancelado" en lugar de "El QR venció". Al confirmarse pasa a Ticket y de ahí a Dormida.

### Ticket
- Mesa, platillos con sus opciones, consumo (`subtotalCents`), descuento (`discountCents`, si hay), propina (`tipCents`), total (`totalCents` + `tipCents`) y cuántos pagos se hicieron.
- "¡Gracias por tu visita!" y botón **Terminar**. Con él, o después de 60 segundos, pasa a Dormida. Si antes el personal asigna la mesa a alguien más (llega otro `id`), pasa a Menú.

## 8. Red

- **No preguntes cada pocos segundos.** El servidor retiene la consulta del pedido hasta que hay algo nuevo:
  - Cada respuesta de `GET /api/device/order` trae los encabezados `X-Version` y `X-Menu`.
  - La siguiente consulta es `GET /api/device/order?v=<X-Version>`. El servidor contesta en cuanto cambia el pedido o el menú, o a los 25 segundos si no cambió nada. Su tiempo límite es de 40 segundos.
  - Al recibir respuesta, espera 1 segundo y vuelve a consultar. Si falla, espera 3 segundos y consulta sin `v`.
  - Pide el menú al encender y cuando cambie `X-Menu`, aunque esté dormida. Nunca por tiempo.
  - Solo una consulta de estas a la vez, en su propia tarea: no detiene la interfaz ni las peticiones de cambio. Así funciona en todas las pantallas, incluso dormida.
  - Solo la vinculación sigue preguntando cada 3 segundos, sin `v`.
- El pedido también puede cambiar sin que el comensal toque nada: desde su panel, el personal puede cobrar en caja, marcar platillos entregados, agregar, quitar o cancelar un cobro. Reacciona igual: lo que diga el servidor reemplaza lo que hay en pantalla.
- Si la respuesta de `GET order` trae el encabezado `X-Restart: 1`, reinicia el dispositivo. Conserva el token.
- **Una sola petición de cambio a la vez.** Mientras responde, deshabilita los botones y muestra que está trabajando. Descarta las consultas que se hayan quedado viejas.
- **Nunca reintentes solo un POST, PATCH o DELETE**: podría duplicar el platillo. Si falla la red, pide el pedido actual y deja que el comensal decida.
- Tiempo límite de 5 segundos; 20 para `POST payments` y 40 para la consulta que espera cambios.
- Sin conexión: aviso visible que no tape la pantalla, y reconexión automática.

### Sin internet y red de respaldo

- El servidor está en internet: sin internet no hay pedidos. No pruebes la conexión con otras páginas: lo único que cuenta es si el servidor responde; cualquier respuesta HTTP, aunque sea un error, es que sí.
- La validación del certificado necesita la hora: sincronízala por NTP al conectar.
- Si el WiFi se cae o el servidor deja de responder por 60 segundos, prueba la siguiente red de la lista, hasta 15 segundos cada una, y da vueltas hasta que el servidor responda. Quédate en esa mientras funcione.
- Cambiar de red no borra el token ni lo que el comensal está haciendo. Al reconectar, pide menú y pedido.

### Detalles del servidor

Detalles que suelen causar errores:

- Puede responder con `Transfer-Encoding: chunked`, sin `Content-Length`. Lee hasta el final en un búfer que crezca, en PSRAM.
- No mandes `Accept-Encoding: gzip`, o la respuesta llegará comprimida.
- Reutiliza la conexión TLS (keep-alive): abrir una nueva cuesta memoria y casi un segundo. Tolera que el servidor la haya cerrado y reconecta.

## 9. Fotos

- Siempre JPG *baseline* de 240×240 y de 100 KB como máximo.
- Descárgalas en segundo plano, de una en una, con las visibles primero. La interfaz no espera por ellas.
- Guárdalas en PSRAM usando `photo` completa como llave; si la foto cambia, la ruta cambia. Cuando falte memoria, descarta la que lleva más tiempo sin usarse.
- Si una falla, deja el recuadro con la inicial.
- **Colores:** la pantalla espera azul, verde, rojo (BGR). Después de decodificar el JPG y antes de dibujarlo, intercambia el rojo y el azul de cada píxel, una sola vez por foto. Con 24 bits (RGB888) se intercambian los bytes 0 y 2 de cada píxel; con 16 bits (RGB565), `(p >> 11) | (p & 0x07E0) | ((p & 0x1F) << 11)`, con `p` de tipo `uint16_t`. Si la librería puede entregar BGR directamente, usa esa opción en lugar del intercambio. No cambies la configuración de color de la pantalla si los botones y textos ya se ven bien.

## 10. Imágenes de pey

Descárgalas y conviértelas tú al tamaño indicado:

| Imagen | Tamaño | Dónde va |
| --- | --- | --- |
| https://docs.pey.mx/img/design/pey_codi_light.svg | 440 px de ancho | Conectando y vinculación, arriba del texto o del código |
| la misma | 200 px de ancho | Cuenta, Propina y QR, en la columna de al lado |
| https://docs.pey.mx/img/design/loading_codi.gif | 200×200 y 6 cuadros por segundo | QR, bajo el logotipo: muestra cómo se paga en la app del banco |
| https://docs.pey.mx/img/design/pey_blue.svg | 140 px de ancho | Ticket, junto al agradecimiento |

- El GIF original mide 500×500, pesa 1.6 MB y es transparente: redúcelo sobre fondo blanco, con 64 colores y sin difuminado. Queda en unos 100 KB.
- **Grábalas en el programa**; el ESP32 no las descarga. Los SVG conviértelos a PNG y de ahí al formato nativo de la librería con transparencia (en LVGL, RGB565A8 con su convertidor de imágenes). El GIF va como archivo, con el decodificador de GIF de la librería (en LVGL, `lv_gif`); su lienzo va en PSRAM.
- Sobre fondo oscuro usa `pey_codi_dark.svg` y `pey-logo-blanco.svg`, de la misma ruta. El GIF ponlo sobre blanco.
- Son logotipos oficiales: no los deformes, recortes ni cambies de color, y deja espacio alrededor.
- El azul de pey es `#0067F1`. Úsalo como color principal de botones y elementos activos en todas las pantallas.
- El intercambio de rojo y azul de las fotos **no** se aplica aquí. Si el logotipo sale naranja, dímelo.
- En QR, el código conserva su tamaño: si no caben las dos cosas al lado, quita primero el GIF. La animación va detenida en cualquier otra pantalla.

## 11. Cómo trabajar

Separa en módulos: configuración, red y API, estado y lógica, pantallas. La decisión de pantalla (sección 6) y la lectura del JSON no deben depender del hardware, para poder probarlas en la computadora si el framework lo permite.

Avanza en este orden, compilando en cada paso:

1. WiFi, vinculación y guardado del token.
2. Dormir y despertar.
3. Menú, pedido y ordenar.
4. Cuenta, propina y QR.
5. Cuenta dividida y ticket.
6. Fotos e imágenes de pey.
7. Errores y pérdida de conexión.

No agregues funciones que no estén aquí. Si algo no se puede hacer con el hardware o la librería del proyecto, dímelo en lugar de omitirlo.

## 12. Pruebas

Para pagar sin dinero real, pídeme que arranque el servidor con `npm run demo`. Cada QR de la demo contiene algo como `{"TYP":1,"IDC":"3"}`, y para simular que se pagó ejecuto en la computadora:

```bash
curl -X POST http://127.0.0.1:4010/pagar/3
```

La demo borra sus datos en cada arranque, así que el ESP32 pedirá vincularse otra vez. Es lo esperado.

Está terminado cuando, en la placa:

- [ ] Un ESP32 nuevo muestra su código, se vincula y sigue vinculado después de apagarlo.
- [ ] Se puede agregar, modificar, cambiar cantidad y eliminar platillos.
- [ ] Al marcar un extra con precio, el botón, el pedido y el ticket muestran el mismo total.
- [ ] Un platillo agotado aparece deshabilitado en menos de 30 segundos.
- [ ] Paga todo junto, con propina, y ve el ticket.
- [ ] Dos comensales dividen la cuenta, cada uno con sus platillos y su propina, y ven el ticket.
- [ ] Al pagar, el QR desaparece solo en menos de 10 segundos.
- [ ] Cancelar el QR permite cambiar la propina.
- [ ] Si el personal cobra en caja, la pantalla avanza sola.
- [ ] Reiniciar con un QR en pantalla regresa a ese mismo QR.
- [ ] Con la mesa libre, la pantalla está apagada. Al tocar **Asignar mesa** en el panel, enciende en el Menú en menos de 5 segundos.
- [ ] Sin comida se apaga a los 60 segundos; al tocarla enciende en el Menú en menos de 1 segundo, sin carga. Con comida no se apaga.
- [ ] Al quedar pagada la cuenta muestra el ticket y se apaga. Con una cuenta dividida no se apaga hasta el último pago.
- [ ] Al aplicar un descuento desde el panel, Cuenta, Propina, QR y Ticket muestran el mismo total.
- [ ] Al cancelar la cuenta desde el panel, la pantalla vuelve al Menú vacío.
- [ ] Al tocar **Liberar mesa** en el panel, se apaga sin mostrar ticket, a más tardar 60 segundos después del último toque.
- [ ] Apagar y encender el WiFi con la pantalla dormida no impide que despierte después.
- [ ] Antes de ordenar, los platillos se pueden cambiar y quitar; después de **Ordenar** quedan bloqueados, y se pueden agregar más.
- [ ] El logotipo de pey se ve azul, y el GIF no hace lenta la pantalla del QR.
- [ ] Al agregar o quitar un platillo desde el panel, la pantalla lo muestra en menos de 15 segundos.
- [ ] Reiniciar y Desvincular desde el panel funcionan sin perder el pedido.
- [ ] Si pey no responde, al pagar avisa que no hay QR y ofrece efectivo.
- [ ] Al confirmar el efectivo en el panel, la pantalla muestra el ticket y se apaga.
- [ ] Con dos redes configuradas, al apagar una cambia sola a la otra sin perder el pedido.
- [ ] Apagar el WiFi y volver a encenderlo no pierde el pedido, no traba la interfaz ni duplica platillos.
- [ ] Un QR real se escanea con la app de un banco. Esta prueba la hago yo.

Al terminar, dime qué probaste en la placa, qué solo compila y qué falta.
