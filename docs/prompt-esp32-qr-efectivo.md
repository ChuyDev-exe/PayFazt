Haz dos cambios en la pantalla del QR, sin Arduino, en las ramas `main` (mesa) y `para-llevar`: el QR más chico y la opción de pagar en efectivo al cancelar.

Motivo: el QR es de CoDi y algunas apps, como Mercado Pago y Revolut, no lo leen. Esos clientes deben poder pasar a efectivo sin repetir su cuenta.

El servidor no cambia. Usa las rutas, el token y el manejo de red que ya tienes. El ESP32 solo habla con el servidor, nunca con la API de CoDi.

## 1. QR más chico

- Pinta cada cuadro del QR de pago a **4 × 4 píxeles**, en lugar de `floor(alto / filas)`. Con 85 filas mide 340 × 340 px; antes medía 425.
- Ponlo en una sola constante, `QR_PX_POR_CUADRO = 4`. No la bajes: con cuadros más chicos los celulares pueden dejar de leerlo.
- `GET /api/device/qr` no cambia: filas de texto con `1` negro y `0` blanco, y el margen blanco ya incluido. Pinta también ese margen.
- Negro y blanco puros, píxeles enteros, sin escalar, sin suavizado y sin nada encima.
- Centra el QR en su espacio. Usa lo que se libera para el monto y los textos.
- Cambia el texto de ayuda por: **"Escanéalo desde la sección CoDi de la app de tu banco"**. Debajo, más chico: **"¿Tu app no lo lee? Toca Cancelar y paga en efectivo"**.
- El QR de seguimiento de `para-llevar` no cambia.

## 2. Efectivo al cancelar

Al tocar **Cancelar** en la pantalla del QR, todavía no llames al servidor. Abre una ventana:

- Título: **"¿No pudiste pagar con el QR?"**
- Texto: **"Si ya lo pagaste, espera unos segundos: la pantalla avanza sola."**
- Tres botones:
  1. **"Pagar en efectivo"** (principal). En `para-llevar` dice **"Pagar en caja"**.
  2. **"Volver a mi cuenta"**. En `para-llevar` dice **"Volver a mi pedido"**.
  3. **"Seguir con el QR"**: cierra la ventana y no llama al servidor.

En `para-llevar`, usa la misma ventana si el cobro se mandó al celular. Cambia el título a "¿No te llegó el cobro?" y el tercer botón a "Seguir esperando".

### Pagar en efectivo

1. Deshabilita los botones y muestra "Un momento…".
2. Llama `DELETE /api/device/payments`. Responde con el pedido.
3. Revisa esa respuesta **antes de seguir**. Si `paid` trae un pago nuevo o `status` es `paid`, el cliente alcanzó a pagar: muestra "¡Pago recibido!" y sigue el flujo normal. **No pidas el efectivo.**
4. Si no se pagó y ya no viene `pending`, llama `POST /api/device/payments` con **el mismo cuerpo con el que creaste ese cobro**, más `"method": "efectivo"`:
   - Mesa, toda la cuenta: `{"tipPercent": 10, "method": "efectivo"}`
   - Mesa, cuenta dividida: `{"tipPercent": 10, "items": [{"itemId": 12, "quantity": 1}], "method": "efectivo"}`
   - Para llevar: `{"phone": "5512345678", "method": "efectivo"}`. Si el cobro original llevaba `"method": "celular"`, cámbialo por `"efectivo"`.
5. El pedido llega con `pending.method: "efectivo"`. Ve a la pantalla de efectivo que ya existe, con el monto de `pending.amountCents`. El personal confirma el dinero en su panel; el cliente no puede confirmarlo.

Para esto, guarda en RAM el cuerpo con el que creaste el cobro (`tipPercent`, `items`, `phone`) y bórralo cuando se pague o se cancele.

Si la placa se reinició con el QR en pantalla, ya no tienes ese cuerpo. **No lo inventes ni cobres toda la cuenta.** En ese caso, oculta el botón de efectivo y deja los otros dos.

### Volver a mi cuenta

Llama `DELETE /api/device/payments` y haz lo mismo que hoy hace Cancelar.

### Si algo falla

- **Falla el `DELETE`:** el QR sigue vigente. Déjalo en pantalla y avisa "No se pudo cancelar. Intenta otra vez".
- **Se corta la red a la mitad:** pide `GET /api/device/order` al volver y muestra lo que diga el servidor.
- **El `DELETE` funcionó pero falla el `POST`:** avisa "No se pudo pedir el efectivo" con los botones "Intentar otra vez", que repite solo el `POST`, y "Volver a mi cuenta".
- **El `POST` responde `409`:** la cuenta cambió o ya hay otro cobro. Muestra el mensaje del servidor, pide el pedido otra vez y muestra lo que corresponda.
- **El pago llega, o el personal cancela el cobro, con la ventana abierta:** cierra la ventana y sigue el flujo normal.

La ventana no detiene el long-poll ni los tiempos de inactividad.

## No cambies

La API, el cálculo de montos, los demás diseños, la pantalla de efectivo ni el ahorro de energía.

## Pruebas

- [ ] El QR de pago mide 340 px con 85 filas y se lee con la app de un banco con CoDi, a unos 20 cm. Esta prueba la hago yo.
- [ ] Cancelar → "Seguir con el QR" deja el mismo QR y no llama al servidor.
- [ ] Cancelar → "Volver a mi cuenta" permite cambiar la propina.
- [ ] Cancelar → "Pagar en efectivo" con 15 % de propina: el panel muestra el mismo monto que tenía el QR.
- [ ] Lo mismo con la cuenta dividida: solo se cobra la parte de ese comensal.
- [ ] El personal confirma el efectivo y la pantalla avanza sola.
- [ ] Si el QR se paga mientras la ventana está abierta, la pantalla muestra el pago y no pide efectivo.
- [ ] Sin red, Cancelar no borra el QR de la pantalla.
- [ ] Después de reiniciar con un QR en pantalla, no aparece el botón de efectivo.
- [ ] En `para-llevar`, "Pagar en caja" funciona desde el QR y desde el cobro al celular, también al pagar un extra.

Al terminar, dime qué archivos cambiaste, en qué ramas, y cuáles pruebas hiciste en la placa y cuáles no.
