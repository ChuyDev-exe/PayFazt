import { staffRoute } from "@/Libs/Api";
import { changes } from "@/Libs/Db";
import { syncPayments } from "@/Libs/Pos";

/** Avisa al panel cada vez que algo cambia, para que no tenga que preguntar. */
export const GET = staffRoute(() => {
  let stop = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = () => controller.enqueue("data:\n\n");
      // Detecta los pagos aunque el dispositivo de la mesa esté desconectado.
      const timer = setInterval(syncPayments, 5000);
      stop = () => {
        clearInterval(timer);
        changes.off("change", send);
      };
      changes.on("change", send);
      controller.enqueue(":\n\n");
    },
    cancel: () => stop(),
  }).pipeThrough(new TextEncoderStream());
  // no-transform: comprimido, el aviso se quedaría detenido.
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" },
  });
});
