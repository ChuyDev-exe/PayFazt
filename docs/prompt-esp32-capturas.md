# Prompt: capturas reales de la pantalla del ESP32

Escrito para: el agente que programa el ESP32. Copia desde la línea de abajo.

---

Necesito capturas exactas de lo que muestra la pantalla, pixel por pixel, para usarlas en publicidad. No quiero fotos de la pantalla. Agrega un **modo capturas** al firmware, sin Arduino, en las ramas `main` (mesa) y `para-llevar`.

## Qué hacer

1. **Interruptor para activarlo.** Agrega en menuconfig (Kconfig) la opción `EATFAST_CAPTURAS`, **apagada por defecto**.
   - Sin la opción no se compila nada de esto: el firmware normal no debe tener el servidor de capturas.
2. **Servidor HTTP.** Con la opción encendida, levanta un servidor con `esp_http_server` en el puerto 80 y escribe la IP en el monitor serie al conectarse:
   ```
   Capturas: http://<IP>/
   ```
3. **`GET /captura.bmp`** toma la pantalla tal como se ve en ese momento y la responde como BMP de 24 bits sin compresión, al tamaño real de la pantalla (800×480 si esa es su resolución). Para no detener el tocado, la toma se agenda en la tarea de la interfaz.
   - Con LVGL 9: `lv_snapshot_take(lv_screen_active(), LV_COLOR_FORMAT_RGB565)`.
   - Con LVGL 8: `lv_snapshot_take(lv_scr_act(), LV_IMG_CF_TRUE_COLOR)`.
   - Si no usas LVGL, lee el framebuffer.
   - Mientras se toma, protege LVGL con su mutex o lock y no toques la interfaz desde otra tarea sin él.
   - Guarda el búfer en PSRAM.
   - Convierte de RGB565 a RGB888 renglón por renglón mientras lo envías con `httpd_resp_send_chunk`. No armes un segundo búfer completo.
   - Recuerda que en BMP los renglones van de abajo hacia arriba y cada uno se rellena a múltiplo de 4 bytes.
   - Libera el búfer al terminar.
   - Responde con `Content-Type: image/bmp` y `Content-Disposition: attachment; filename="<pantalla>.bmp"`, donde `<pantalla>` es el nombre de la pantalla actual (`menu`, `propina`, `qr`…).
4. **`GET /`** muestra una página HTML mínima con:
   - un botón "Capturar" que descarga `/captura.bmp`;
   - el nombre de la pantalla actual;
   - un aviso: "Solo para capturas. No dejes este firmware instalado en el restaurante".
5. **Sin cambios visuales.** No cambies diseño, textos, flujo, API ni QR. La captura debe ser idéntica a lo que ve el comensal, incluidas fotos de platillos, chips, barra superior y el QR con sus pixeles exactos.
6. **Si falta memoria** (sin PSRAM suficiente para el búfer), responde 503 con el motivo, sin reiniciar la placa.

## Prueba

- Compila con la opción encendida y abre `http://<IP>/`.
- La captura descargada debe medir exactamente la resolución de la pantalla y verse idéntica a la pantalla, con los mismos colores.
- Si sale con los colores cambiados, corrige el orden de bytes del RGB565.
- Si sale de cabeza, corrige el orden de los renglones del BMP.
- Compila sin la opción y confirma que el servidor no existe.

## Al terminar

Dime cómo encender la opción en menuconfig y en qué orden tocar la pantalla para llegar a cada una de estas pantallas, con datos reales del servidor:

- **Mesa:**
  - vinculación con su código;
  - menú con un pedido (un platillo editable y uno entregado);
  - detalle de platillo con opciones;
  - cuenta;
  - dividir cuenta;
  - propina con 15 % elegido;
  - QR esperando pago;
  - efectivo;
  - ticket;
  - banner de sin conexión.
- **Para llevar:**
  - inicio;
  - carrito con algo ya pagado y algo por pagar;
  - celular;
  - pago con QR;
  - pago al celular;
  - confirmación con número de orden;
  - agregar a mi pedido.
