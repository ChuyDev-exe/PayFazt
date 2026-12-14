import { staffRoute } from "@/Libs/Api";
import { changeVersion, nextChange } from "@/Libs/Db";
import { syncPayments } from "@/Libs/Pos";

// Vercel corta las funciones largas: se cierra antes y el navegador se reconecta solo.
const OPEN_MS = 240_000;
const PAYMENTS_MS = 5_000;

/** Avisa al panel cada vez que algo cambia, para que no tenga que preguntar. */
export const GET = staffRoute(async (request) => {
  const encoder = new TextEncoder();
  let seen = await changeVersion();
  const stream = new ReadableStream({
    start(controller) {
      const send = (text: string) => controller.enqueue(encoder.encode(text));
      const loop = async () => {
        const until = Date.now() + OPEN_MS;
        while (!request.signal.aborted && Date.now() < until) {
          // Detecta los pagos aunque el dispositivo de la mesa esté desconectado.
          await syncPayments();
          await nextChange(seen, Math.min(PAYMENTS_MS, until - Date.now()), request.signal);
          const now = await changeVersion();
          if (now !== seen && !request.signal.aborted) send("data:\n\n");
          seen = now;
        }
      };
      send(":\n\n");
      // Si el navegador ya se fue, el flujo está cerrado y no hay a quién avisar.
      loop().then(
        () => request.signal.aborted || controller.close(),
        (error) => {
          if (request.signal.aborted) return;
          console.error(error);
          controller.error(error);
        },
      );
    },
  });
  // no-transform: comprimido, el aviso se quedaría detenido.
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" },
  });
});
