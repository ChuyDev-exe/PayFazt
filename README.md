<div align="center">

<img src="docs/banner.svg" alt="QRico — punto de venta para restaurantes" width="100%" />

# QRico

**El punto de venta que conecta tu salón, tu menú y tus mesas con CoDi.**

[![Next.js](https://img.shields.io/badge/Next.js-16.5-000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Node](https://img.shields.io/badge/Node-24-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![SQLite](https://img.shields.io/badge/SQLite-local-003B57?logo=sqlite&logoColor=white)](https://sqlite.org)
[![CoDi](https://img.shields.io/badge/CoDi-México-EA580C)](https://www.banxico.org.mx)

[Capturas](#capturas) · [Qué incluye](#qué-incluye) · [Inicio rápido](#inicio-rápido) · [API](#api) · [Documentación](#documentación)

</div>

---

## Capturas

> Datos de demostración de **Casa Codi**.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/salon.png" alt="Salón con el plano de mesas" /></td>
    <td width="50%"><img src="docs/screenshots/diseno.png" alt="Diseñador del restaurante" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Salón: plano, estados y cuentas abiertas</sub></td>
    <td align="center"><sub>Diseñador: mesas, sillas, zoom y duplicado</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/reportes.png" alt="Reportes y corte de caja" /></td>
    <td width="50%"><img src="docs/screenshots/ajustes.png" alt="Ajustes del restaurante" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Reportes: ventas, propinas y platillos más vendidos</sub></td>
    <td align="center"><sub>Ajustes: datos del restaurante y del ticket</sub></td>
  </tr>
</table>

## Qué incluye

| Módulo | Para qué sirve |
| --- | --- |
| **Salón** | Plano visual de mesas con estados en vivo, cuentas abiertas, pagos y tickets. |
| **Menú** | Platillos con foto local o por URL, precio, opciones, inventario, filtros e importación CSV. |
| **Diseño** | Arrastra mesas y grupos de sillas, con zoom, imán, duplicado y atajos de teclado. |
| **Dispositivos** | Vincula, reinicia y desvincula las pantallas ESP32 de cada mesa. |
| **Reportes** | Ventas de hoy, propinas, ticket promedio, últimos 7 días y platillos más vendidos. |
| **Ajustes** | Nombre, dirección, teléfono, RFC y mensaje del ticket del restaurante. |
| **API** | API para el panel, para el ESP32 y eventos SSE para actualizar la interfaz. |

### Lo que hace diferente a QRico

- **Sin nube obligatoria:** el panel, la base de datos y los ESP32 viven en la red del restaurante.
- **El servidor manda:** el ESP32 siempre redibuja con la respuesta completa del pedido.
- **Cobro con CoDi:** el servidor genera el QR y el ESP32 solo lo pinta.
- **Pago en efectivo:** si falla internet, el comensal puede pedir cobro en efectivo y el personal lo confirma.
- **Flujo real de mesa:** asignar, ordenar, entregar, descontar, dividir cuenta, cancelar y cerrar.
- **Diseñador propio:** el plano del salón se edita sin salir del panel y se guarda solo.

## Inicio rápido

Requiere **Node 24**.

```bash
git clone <url-del-repositorio>
cd codi-pos-restaurant
npm install
cp .env.example .env.local
```

Completa `.env.local`:

```bash
ADMIN_PASSWORD=tu-contraseña-del-panel
PEY_API_KEY=tu-llave-de-pey-con-codi
DATABASE_URL=postgresql://...   # la de Supabase, o pglite:pos-data para trabajar sin internet
```

Arranca el panel:

```bash
npm run dev
```

Abre <http://localhost:3000>, entra con `ADMIN_PASSWORD` y:

1. Agrega platillos en **Menú**.
2. Crea mesas en **Diseño** o **Dispositivos**.
3. Acomoda el salón en **Diseño**.
4. Configura los datos del restaurante en **Ajustes**.
5. Vincula un ESP32 desde **Dispositivos**.

Los datos se guardan en Postgres (Supabase). Las tablas se crean solas la primera vez que arranca el servidor.

## Publicar en Vercel con Supabase

1. **Supabase:** crea un proyecto en la región **East US (North Virginia)**, la misma donde corre Vercel: cada pantalla hace varias consultas por petición y la distancia se nota. En **Connect → Transaction pooler** copia la dirección (puerto `6543`) y pon tu contraseña de la base.
2. **Copiar tus datos (opcional):** si ya usabas la versión con `pos.db`, con `DATABASE_URL` de Supabase en `.env.local`:
   ```bash
   node --env-file=.env.local scripts/copiar-a-supabase.mjs pos.db
   ```
   Copia menú, fotos, mesas, plano, cuentas e información del restaurante. Solo funciona con una base vacía.
3. **Vercel:** importa el repositorio y agrega `ADMIN_PASSWORD` y `PEY_API_KEY` en **Settings → Environment Variables**. Si creaste Supabase desde Vercel (**Storage → Supabase**, conectado al proyecto), la base ya viene en `POSTGRES_URL` y no necesitas `DATABASE_URL`. Si no, agrega `DATABASE_URL`. Despliega.
4. **ESP32:** cambia la URL del servidor a la de Vercel, con `https` (ver `docs/prompt-esp32.md`).

Ten en cuenta:

- **Sin internet en el restaurante no funciona nada**: ni pedidos ni pantallas.
- El plan gratuito de Vercel no permite uso comercial.
- Las tablas tienen seguridad por filas activada y sin políticas: la API pública de Supabase no puede leerlas; solo el servidor.

## Configuración

| Variable | Obligatoria | Descripción |
| --- | :---: | --- |
| `ADMIN_PASSWORD` | Sí | Contraseña del panel. También firma la sesión. |
| `PEY_API_KEY` | Sí para CoDi | Llave de pey con CoDi activo. Sin ella no se generan QR. |
| `DATABASE_URL` | Sí, salvo que exista `POSTGRES_URL` | Postgres. En Supabase, el *Transaction pooler* (puerto `6543`). `pglite:carpeta` usa Postgres dentro de Node, para trabajar sin Supabase. |
| `PEY_API_URL` | No | URL de pey. Por defecto `https://api.pey.mx`; la demo usa el simulador local. |

> `.env.local` no se sube al repositorio. Usa `.env.example` como plantilla.

## Cómo funciona

### Menú e importación

- Cada platillo puede tener una foto subida o el link directo de una imagen `http://` o `https://`.
- **Menú → Importar menú** agrega hasta 500 platillos desde un CSV de hasta 750 KB, con comas o punto y coma. Hay una plantilla descargable en la misma ventana.
- El encabezado debe incluir `nombre,precio`; `descripcion,imagen` son opcionales. La importación es atómica: un dato inválido o un nombre repetido impide que se agregue cualquier fila.
- Las fotos por URL se cargan desde su sitio de origen: el link debe ser público y seguir disponible. No se descarga una copia en la base de datos.

### Salón y mesas

- El plano muestra cada mesa y grupo de sillas en la posición guardada.
- Los colores indican **libre**, **asignada o pidiendo**, **pagando** o **paga en efectivo**.
- **Asignar mesa** despierta la pantalla y abre un pedido vacío.
- **Liberar mesa** la apaga si no tiene platillos.
- Sin platillos la pantalla se duerme al minuto; con platillos sigue encendida hasta que la cuenta queda pagada.

### Pedido y orden

- Lo que agrega el comensal llega como `ordered: false` y todavía puede cambiarlo.
- Al tocar **Ordenar** queda bloqueado para el comensal: solo el personal puede modificarlo.
- El personal también puede **Ordenar por el comensal**.
- No se puede pagar ni entregar algo sin ordenar.

### Cobro

- **Todo junto** o **cuenta dividida** por comensal.
- Propina de 0 %, 10 %, 15 % o 20 %.
- **CoDi:** QR generado por el servidor.
- **Efectivo:** el comensal pide el cobro y el personal lo confirma desde el panel.
- **Caja:** el personal cobra lo que falte desde la cuenta.

### Cobrar desde el panel

Si la pantalla de la mesa falla, en **Editar cuenta** el personal cobra a cada comensal por separado: elige lo que consumió y su propina, y genera su cobro. Puede haber varios a la vez, y cada tarjeta muestra lo que consumió, su parte del descuento, la propina y el total.

- **Generar QR:** el comensal lo escanea en la pantalla con la app de su banco.
- **Enviar al celular:** con su número de 10 dígitos, el cobro de CoDi le llega a la app de su banco y solo lo aprueba. Se guardan solo los últimos 4 dígitos.
- **Pagar con efectivo:** si no puede pagar con su banco, el personal recibe el dinero y lo confirma; su QR se cancela.

Cuando pey confirma un pago, el panel se actualiza solo en unos segundos.

### Descuentos y cancelación

- **Descuento** en porcentaje o pesos a toda la cuenta. Reemplaza al anterior.
- Si la cuenta se divide, el descuento se reparte según lo que paga cada quien.
- **Cancelar cuenta** no cobra y libera la mesa; lo no entregado regresa al inventario.
- No se puede cancelar si ya se recibió algún pago.

### Pantalla para llevar

- Se vincula en **Dispositivos → Vincular pantalla**, con su código y la opción **Para llevar (sin mesa)**. No usa ninguna mesa ni sale en el plano.
- Cada cliente elige, escribe su celular y paga con QR en la pantalla, con el cobro de CoDi en su celular o en caja.
- Ya pagado, la orden aparece en **Salón → Para llevar** y la cocina la marca **Listo para recoger** y **Ya la recogió**.
- Mientras la preparan puede agregar más: se cobra solo el extra. Desde otra visita a la pantalla, con **Agregar a mi pedido** (número de orden y celular).
- La pantalla muestra un QR con la liga pública `/pedido/<liga>`: ahí el cliente ve el avance desde su celular, sin cuenta.
- Al terminar, lo que no pagó se quita y la pantalla queda libre para el siguiente.

### ESP32

- Cada dispositivo se vincula una vez con un código de 4 dígitos.
- El token se guarda en el dispositivo; el programa es el mismo para todas las mesas.
- El ESP32 consulta el pedido con `GET /api/device/order?v=<X-Version>`: el servidor espera hasta 25 segundos a que cambie algo.
- El panel escucha `GET /api/events` por SSE para actualizarse sin preguntar cada segundo.
- Si el ESP32 recibe `401`, borra su token y vuelve a mostrar su código de vinculación.

## API

### Personal

Usa la sesión de `/api/login` (cookie).

| Método | Ruta | Cuerpo | Para qué |
| --- | --- | --- | --- |
| `POST` | `/api/login` | formulario con `password` | Iniciar sesión |
| `GET` | `/api/tables` | | Ver mesas, posiciones y tokens |
| `POST` | `/api/tables` | `{"name", "seats"?, "shape"?, "kind"?}` | Crear una mesa; con `"kind": "llevar"`, una pantalla para llevar |
| `POST` | `/api/tables/:id/asignar` | | Asignar la mesa: despierta su pantalla |
| `POST` | `/api/tables/:id/liberar` | | Liberar una mesa sin platillos |
| `POST` | `/api/devices` | `{"code", "tableId"}` | Vincular un ESP32; con `"tableId": "llevar"`, como pantalla para llevar, sin mesa |
| `POST` | `/api/orders/:id/caja` | | Cobrar en caja lo que falte |
| `POST` | `/api/orders/:id/descuento` | `{"percent"}` o `{"cents"}` | Descuento a toda la cuenta; con `0` se quita |
| `POST` | `/api/orders/:id/cancelar` | | Cancelar la cuenta; responde `409` si ya hay pagos |
| `POST` | `/api/orders/:id/entregar` | `{"items": [{"id", "quantity", "options"}]}` | Marcar platillos entregados |
| `POST` | `/api/orders/:id/listo` | | Para llevar: listo para recoger |
| `POST` | `/api/orders/:id/recogido` | | Para llevar: lo recogió y se cierra; `409` si falta pagar |
| `POST` | `/api/payments/:id/efectivo` | | Confirmar un pago en efectivo (`id` es `pending.id`) |
| `GET` | `/api/events` | | SSE: avisa al panel cuando cambia algo |

`GET /api/events` mantiene la conexión abierta y usa la sesión del personal, no el token del ESP32. Cada cambio manda un evento vacío para refrescar la interfaz.

### ESP32

Cada petición lleva `Authorization: Bearer <token de la mesa>`. Los montos van en **centavos** y los errores responden `{"error": "..."}`.

| Método | Ruta | Cuerpo | Para qué |
| --- | --- | --- | --- |
| `POST` | `/api/device/pair` | | Código y token nuevos |
| `GET` | `/api/device/menu` | | Platillos |
| `GET` | `/api/device/order?v=` | | Pedido y estado del pago; con `v` espera cambios |
| `POST` | `/api/device/order` | | Ordenar lo que se agregó |
| `POST` | `/api/device/items` | `{"productId", "quantity"?, "options"?}` | Agregar un platillo |
| `PATCH` | `/api/device/items/:id` | `{"quantity", "options"?}` | Modificar lo no ordenado; con `0` se quita |
| `POST` | `/api/device/payments` | `{"tipPercent", "items"?}` | Generar el QR |
| `POST` | `/api/device/payments` | `{"tipPercent", "items"?, "method": "efectivo"}` | Pedir pagar en efectivo |
| `DELETE` | `/api/device/payments` | | Cancelar el QR o el cobro en efectivo |
| `POST` | `/api/device/payments` | `{"phone", "method"?: "celular" \| "efectivo"}` | Para llevar: el celular es obligatorio; con `celular` el cobro llega ahí |
| `GET` | `/api/device/qr` | | QR como filas de `1` y `0` |
| `GET` | `/api/device/qr?seguimiento` | | Para llevar: QR de la liga para seguir el pedido |
| `POST` | `/api/device/takeout` | `{"number", "phone"}` | Para llevar: "Agregar a mi pedido" |
| `DELETE` | `/api/device/takeout` | | Para llevar: el cliente terminó; la pantalla queda libre |
| `GET` | `/api/photos/:id` | | Foto JPG del platillo |

- **Todo junto:** omite `items` al generar el QR.
- **Dividir cuenta:** manda `[{"itemId", "quantity"}]` por cada comensal.
- **Tipo de pantalla:** `GET /api/device/order` manda `X-Kind: mesa` o `X-Kind: llevar`.
- **Long-poll:** guarda `X-Version` y `X-Menu` de cada respuesta; usa `?v=<X-Version>` en la siguiente. Espera 1 segundo entre respuestas y 3 segundos si falla.

### Ejemplo de platillo

```json
{
  "id": 1,
  "name": "Tacos al pastor",
  "description": "Tortilla de maíz, carne al pastor, piña",
  "priceCents": 2550,
  "options": ["Sin cebolla", "Queso"],
  "optionDetails": [
    { "name": "cebolla", "priceCents": 0, "included": true },
    { "name": "Queso", "priceCents": 1500, "included": false }
  ],
  "stock": 8,
  "available": true,
  "photo": "/api/photos/1?v=1796834062355"
}
```

- `priceCents` en el pedido ya incluye los extras.
- `totalCents` ya trae el descuento: `subtotalCents - discountCents`.
- `ordered: true` bloquea el renglón para el comensal.
- `delivered: true` indica que ya está en la mesa.

### Si pey no responde

Los pedidos siguen funcionando; solo falla el QR:

1. `POST /api/device/payments` responde `502`.
2. El ESP32 ofrece pagar en efectivo con `"method": "efectivo"`.
3. El panel muestra **Ya pagó $X en efectivo**.
4. Al confirmarlo, la cuenta se cierra y la mesa queda libre.

## Pruebas y demo

```bash
npm test        # pruebas de lógica, pagos, mesas y reportes
npm run lint    # ESLint
npm run build   # build de producción
```

Para probar la API sin cobrar dinero real:

```bash
npm run demo
```

Eso levanta el POS con un pey simulado y una base desechable en `demo-db/`, sin usar Supabase. Después importa `postman/` en Postman:

- Elige el environment **QRico - Local**.
- Pon la contraseña del panel en `adminPassword`.
- Ejecuta **Correr todo: pedido y pago** (16 escenarios).
- Para eventos en vivo usa **10. Eventos en vivo (panel) → Escuchar cambios (SSE)**.

La colección guarda automáticamente `deviceToken`, `orderId`, `mesaId`, `pagoId`, `version` y `menu`.

## Estructura del proyecto

```text
app/
  (panel)/            Salón, menú, dispositivos, diseño, reportes y ajustes
  api/                API del panel, del ESP32 y eventos SSE
  components/         UI compartida, modales, tabs, toasts y diseñador
  actions.ts          Server Actions del panel
  client.tsx          Formularios, notificaciones y selector de platillos
Libs/
  Pos.ts              Lógica de mesas, pedidos, pagos, diseño y reportes
  Db.ts               Postgres (Supabase), tablas y aviso de cambios
  Codi.ts             Integración con pey / CoDi
  Auth.ts             Sesión del personal
  Photo.ts, Qr.ts     Fotos y QR
docs/
  banner.svg
  screenshots/
  prompt-esp32.md
  prompt-rediseno-ui-esp32.md
postman/              Colección y environments
scripts/demo.mjs      Demo con pey simulado
scripts/copiar-a-supabase.mjs  Copia los datos de pos.db a Supabase
```

## Scripts

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Panel en desarrollo en `localhost:3000` |
| `npm run build` | Build de producción |
| `npm start` | Servir el build |
| `npm test` | Pruebas con `node:test` |
| `npm run lint` | ESLint |
| `npm run demo` | POS + pey simulado con base desechable |

## Documentación

- [`docs/prompt-esp32.md`](docs/prompt-esp32.md) — contrato completo del firmware ESP32.
- [`docs/linkedin/`](docs/linkedin/) — imágenes para publicar en LinkedIn (5 cuadradas de 1800×1800 y una horizontal de 1800×941).
- `/conoce` — presentación pública de QRico; quien entra a la raíz sin sesión la ve ahí mismo.
- `/proceso` y `/quienes-somos` — cómo se hizo QRico y quién lo hace; también públicas.
- `/demo` — las dos pantallas del dispositivo en WebAssembly, con un servidor simulado en el navegador (`app/demo/servidor.ts`): no toca la base ni pey, y el QR es de prueba. El firmware compilado va en `public/demo/` (`mesa.js/.wasm` y `llevar.js/.wasm`); el contrato está en `docs/prompt-esp32-wasm.md`.
- [`docs/prompt-esp32-llevar.md`](docs/prompt-esp32-llevar.md) — prompt para el firmware de la pantalla para llevar.
- [`docs/prompt-rediseno-ui-esp32.md`](docs/prompt-rediseno-ui-esp32.md) — prompt para rediseñar la UI del dispositivo con el estilo del panel.
- [`postman/`](postman/) — colección y environments listos para importar.
- [`.env.example`](.env.example) — variables de entorno de ejemplo.

---

<div align="center">
  <sub>Hecho para restaurantes que quieren cobrar fácil, con o sin internet.</sub>
</div>
