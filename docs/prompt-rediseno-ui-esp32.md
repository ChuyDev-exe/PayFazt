# Tarea: rediseñar la interfaz del ESP32 con el estilo del panel web de EatFast

## Contexto

Este repositorio ya tiene el documento funcional `docs/prompt-esp32.md`. **Léelo completo antes de escribir código**: ahí están la API, las reglas de pago, el flujo de pantallas, el manejo de red, el QR y las restricciones de hardware.

Esta tarea es **solo de diseño visual**. No cambies rutas, JSON, reglas de negocio, generación del QR, manejo de red, configuración ni el estado de las pantallas. La interfaz debe verse como el panel web de EatFast, pero adaptada a una pantalla táctil de **800×480 en un ESP32-S3** (si el proyecto usa otra resolución, adapta el diseño sin romper proporciones ni áreas táctiles).

Antes de implementar, dime en pocas líneas:

- Framework y librería de interfaz que usa el proyecto (ESP-IDF + LVGL, Slint, etc.).
- Resolución, controlador de pantalla y táctil, PSRAM disponible.
- Qué fuentes tiene cargadas y si incluyen `á é í ó ú ü ñ Á É Í Ó Ú Ñ ¿ ¡ $ ×`.
- Dónde está definido el tema, los estilos y los componentes actuales.

No cambies de framework ni de librería. Reutiliza la estructura existente.

---

## 1. Lenguaje visual

Traduce el panel web a la pantalla del ESP32 con este sistema de diseño.

### Colores

| Uso | Color | Hex |
| --- | --- | --- |
| Fondo general | crema | `#FBF8F3` |
| Superficie / tarjeta | blanco | `#FFFFFF` |
| Borde suave | piedra | `#E7E5E4` |
| Texto principal | casi negro cálido | `#1C1917` |
| Texto secundario | gris cálido | `#78716C` |
| Marca / acción principal | naranja | `#EA580C` |
| Marca clara | naranja suave | `#FFF7ED` |
| Acento / hover | naranja claro | `#F97316` |
| Éxito / pagado / libre | verde | `#10B981` |
| Éxito suave | verde claro | `#ECFDF5` |
| Aviso / pendiente | ámbar | `#F59E0B` |
| Aviso suave | ámbar claro | `#FFFBEB` |
| Información / cobrando | azul | `#0EA5E9` |
| Información suave | azul claro | `#F0F9FF` |
| Efectivo | violeta | `#8B5CF6` |
| Efectivo suave | violeta claro | `#F5F3FF` |
| Peligro / cancelar | rojo | `#E11D48` |
| Peligro suave | rojo claro | `#FFF1F2` |

- Texto sobre naranja, verde, azul o violeta: blanco puro.
- Nunca uses texto negro sobre el naranja de marca.
- Los estados siempre llevan color + texto, no solo color.

### Tipografía

- Sans geométrica y limpia: Inter, Montserrat, Poppins o la que ya tenga el proyecto.
- Título de pantalla: 28–32 px, semibold.
- Título de sección: 20–22 px, semibold.
- Cuerpo: 16–18 px.
- Texto secundario: 13–14 px.
- Números de dinero y cantidades: tabulares, alineados a la derecha.
- **Verifica en la placa** que la fuente incluya tildes, eñe, signos de apertura, `$` y `×`. Si no, cambia de fuente antes de continuar.

### Forma y espaciado

- Cuadrícula base de 8 px.
- Margen seguro de la pantalla: 24 px.
- Tarjetas: fondo blanco, borde de 1 px `#E7E5E4`, radio 16 px, sombra muy suave (`0 4 12`, negro al 10 %).
- Botones: radio 12 px; altura mínima 56 px; ancho mínimo 120 px.
- Chips y pastillas: radio completo; fondo suave del color del estado; texto del mismo color, semibold.
- Iconos lineales de 2 px, tamaño 20–24 px.
- Separación entre tarjetas: 12–16 px.
- Sin degradados fuertes, sin blur, sin transparencias grandes y sin animaciones costosas. Si el hardware sufre, deja transiciones instantáneas.

### Jerarquía de botones

- **Primario:** fondo naranja `#EA580C`, texto blanco. Una sola acción principal por pantalla.
- **Secundario:** fondo blanco, borde `#E7E5E4`, texto `#44403C`.
- **Éxito:** fondo verde `#10B981`, texto blanco.
- **Peligro:** fondo rojo suave `#FFF1F2`, borde rojo claro, texto `#E11D48`.
- **Deshabilitado:** opacidad 40 %, sin respuesta al toque.
- Todos con feedback al presionar (cambio ligero de tono), nunca con animación de escala lenta.

### Componentes reutilizables

Crea un módulo de tema y otro de widgets para que todas las pantallas compartan:

- `card`: superficie blanca con borde, radio y padding.
- `button_primary`, `button_secondary`, `button_success`, `button_danger`.
- `chip_estado`: libre, ocupada, pagando, efectivo, agotado, entregado, en línea, sin conexión.
- `modal`: fondo oscuro al 45 %, tarjeta blanca centrada de ~520×320 en 800×480, título, mensaje y dos botones. Úsalo para cancelar QR, cancelar efectivo y acciones destructivas.
- `toast`: aviso breve de 3 segundos, con icono, fondo suave y texto oscuro. Para errores de red, cambios confirmados y mensajes del servidor.
- `stepper`: botones circulares `−` / `+` de 56 px con cantidad central grande.
- `empty_state`: icono en círculo suave, título y texto secundario.
- `skeleton` o placeholder estático: fondo crema/gris mientras carga; evita animaciones de brillo.

### Tabs y navegación

- Si el flujo actual ya tiene secciones, usa un contenedor de pestañas tipo pastilla: fondo blanco, borde suave, segmento activo naranja con texto blanco.
- No inventes categorías ni pantallas nuevas. Si el menú no tiene categorías en la API, no agregues tabs de categorías.
- La barra superior es fija:
  - izquierda: icono de chef en cuadro naranja, “EatFast”, nombre de la mesa;
  - derecha: chip de conexión (`En línea` verde / `Sin conexión` rojo) y acceso al pedido o cuenta.
- El resto de la pantalla respeta la estructura funcional de `docs/prompt-esp32.md`.

---

## 2. Pantallas

Aplica el tema a todas las pantallas existentes, conservando su lógica y sus textos en español de México.

### Vinculación

- Fondo crema, tarjeta blanca centrada.
- Logo de chef, título “Vincula esta pantalla”.
- Código de 4 dígitos enorme (64–96 px), en naranja, con espaciado entre dígitos.
- Texto “Pide al personal que vincule este dispositivo”.
- Chip de estado “Esperando vinculación…” en ámbar.
- Mientras conecta: “Conectando…” con indicador discreto.
- Si vence o falla: mensaje claro y botón “Reintentar” secundario.

### Menú

- Barra superior con mesa y estado.
- Título “Menú” y subtítulo “Toca un platillo para agregarlo”.
- Zona izquierda (2/3): tarjetas de platillos.
  - Foto 96×96 con radio 12; si no hay foto, inicial del platillo en círculo crema.
  - Nombre en 18 px semibold, precio en chip naranja suave o texto naranja.
  - Descripción corta en gris, máximo 2 líneas.
  - Agotado: tarjeta atenuada, chip rojo suave “Agotado”, sin respuesta al toque.
- Zona derecha (1/3): tarjeta “Tu pedido” con:
  - renglones con nombre, opciones y precio;
  - stepper `−` / `+`;
  - botón de eliminar pequeño en rojo suave;
  - “Entregado” como chip verde, sin controles;
  - total grande alineado a la derecha;
  - botón primario “Pedir la cuenta”, deshabilitado si está vacío.
- Pedido vacío: `empty_state` con icono de platillo y texto “Tu pedido está vacío”.

### Platillo

- Vista tipo hoja completa o modal grande.
- Foto grande a la izquierda (o arriba si la orientación cambia), nombre y descripción.
- Precio en chip naranja.
- Opciones como chips seleccionables: borde gris sin elegir, fondo naranja suave y borde naranja al elegir. Las opciones con costo muestran `+$15.00` en gris.
- Selector de cantidad con stepper grande.
- Botón inferior fijo “Agregar $X” (o “Guardar cambios”), con el total actualizado en tiempo real.
- Botón “Volver” secundario, sin perder la selección.

### Cuenta

- Tarjeta resumen con consumo, pagado, pendiente y total.
- Dos botones grandes:
  - “Todo junto” (primario).
  - “Dividir cuenta” (secundario).
- Si `status` es `open`, botón “Volver al menú”.
- Si es `paying`, sin volver al menú y el primario dice “Pagar todo lo que falta”.
- Si hay un cobro pendiente, muestra un aviso informativo y el botón para cancelarlo con confirmación modal.

### Dividir cuenta

- Título “¿Qué vas a pagar tú?”.
- Solo renglones con `unpaid` mayor a 0.
- Cada renglón con stepper de 0 a `unpaid` y subtotal individual.
- Pie fijo con subtotal grande y botón primario “Continuar”, deshabilitado en 0.
- Botón “Volver” secundario.

### Propina

- Cuatro tarjetas grandes seleccionables: 0 %, 10 %, 15 %, 20 %.
- Cada tarjeta muestra el porcentaje y el importe calculado.
- Ninguna seleccionada al entrar.
- Seleccionada: borde naranja de 2 px, fondo naranja suave, texto naranja.
- Total a pagar y botón primario “Generar QR”.
- Mientras genera: “Generando QR…” y botón deshabilitado.
- Si falla por falta de internet: modal o tarjeta de aviso “No se puede generar el QR. Paga en efectivo.” con botones “Pagar en efectivo” (violeta) e “Intentar otra vez” (secundario).

### QR

- **No apliques el tema al QR.** Fondo blanco puro, módulos negros puros, sin radio, sin sombra, sin transparencia, sin nada encima.
- Respeta exactamente el cálculo de píxeles enteros y el tamaño del documento original. No lo redondees ni lo escales con suavizado.
- Alrededor del QR: fondo crema o tarjeta blanca.
- A la derecha, tarjeta con:
  - monto grande;
  - chip azul “Esperando pago…”;
  - texto “Escanéalo desde la sección CoDi de la app de tu banco”;
  - botón secundario “Cancelar” con modal de tres botones: “Pagar en efectivo”, “Volver a mi cuenta” y “Seguir con el QR”.
- Si cambia `pending.qrString`, vuelve a pedir el QR como ya está definido.
- Cuando el pago se confirma: toast verde “¡Pago recibido!” y transición a Ticket o Cuenta según la regla existente.

### Efectivo

- Tarjeta centrada con icono de mesero o billete.
- Monto grande.
- Chip violeta “Pago en efectivo”.
- Texto “Un mesero vendrá a cobrarte”.
- Estado “Esperando confirmación…” con indicador discreto.
- Botón secundario “Cancelar” con confirmación modal.
- No permitas que el comensal confirme el pago.

### Ticket

- Tarjeta tipo recibo sobre fondo crema.
- Encabezado con mesa, número de cuenta y fecha.
- Renglones con platillos y opciones, consumo, propina y total destacado.
- Separadores punteados suaves.
- Chip verde “Pagada”.
- “¡Gracias por tu visita!” y botón primario “Terminar”.
- Cuenta regresiva discreta si el flujo actual la tiene; no inventes una nueva.

### Estados globales

- **Sin conexión:** banner delgado debajo de la barra superior, fondo ámbar suave o rojo suave, texto oscuro, icono de advertencia. No bloquea la pantalla ni tapa el QR.
- **Reconectando:** chip ámbar “Reconectando…” en la barra superior.
- **Error del servidor:** toast rojo suave con el mensaje en español y, si la pantalla lo permite, botón “Reintentar”.
- **Acción en curso:** botón deshabilitado con texto “Guardando…”, “Generando QR…”, etc.
- **Confirmaciones destructivas:** modal centrado, no toast ni acción inmediata.

---

## 3. Reglas que no se deben romper

- No cambies la API ni el flujo de pantallas de `docs/prompt-esp32.md`.
- El servidor manda: no calcules ni guardes estado del pedido.
- El dinero sigue siendo entero en centavos y se muestra `$1,234.50`.
- El QR se pinta carácter por carácter con píxeles enteros; nunca lo generes, escales ni decores.
- No pongas nada encima del QR.
- Conserva el manejo de token, reconexión, red de respaldo, tiempo límite, `X-Restart` y fotos.
- No uses fuentes sin tildes ni eñe.
- No agregues pantallas ni funciones nuevas.
- No uses blur ni animaciones que retrasen la interacción.
- Mantén botones de al menos 56 px y textos legibles a 60 cm.
- La interfaz no debe bloquearse por red; el rediseño es visual, no lógico.

---

## 4. Cómo trabajar

1. Inspecciona el proyecto y reporta framework, pantalla, fuentes y estructura del tema actual.
2. Crea un módulo único de tokens de color, tipografía, espaciado, radios y sombras, y un módulo de widgets reutilizables (card, botón, chip, modal, toast, stepper, empty state).
3. Aplica el tema en este orden: vinculación, menú, platillo, cuenta, dividir, propina, QR, efectivo, ticket.
4. Compila y prueba en la placa o emulador a 800×480 después de cada pantalla.
5. Toma capturas o describe cómo verificar visualmente cada pantalla.
6. Ajusta contrastes, tamaños táctiles y textos largos con datos reales.
7. Al terminar, entrega:
   - resumen de tokens y widgets creados;
   - lista de pantallas rediseñadas;
   - capturas o evidencia de la placa;
   - confirmación de que API, flujo, QR y red no cambiaron;
   - cualquier limitación del hardware o de la librería.

No empieces escribiendo todas las pantallas a la vez. Primero el tema y los widgets, luego una pantalla de referencia (Menú), valida en la placa y continúa con las demás.
