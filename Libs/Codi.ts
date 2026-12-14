// Cliente de la API de CoDi de pey (https://docs.pey.mx).

/** No se pudo llegar a pey: casi siempre es que no hay internet. */
export class NoConnection extends Error {}

async function pey<T>(path: string, body?: object): Promise<T> {
  if (!process.env.PEY_API_KEY) throw new Error("Falta PEY_API_KEY en .env.local");
  const res = await fetch((process.env.PEY_API_URL ?? "https://api.pey.mx") + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${process.env.PEY_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  }).catch((cause) => {
    throw new NoConnection("No hay conexión con pey", { cause });
  });
  if (!res.ok) throw new Error(`pey respondió ${res.status}: ${await res.text()}`);
  return res.json();
}

/** Crea un QR de CoDi. `seconds` debe ser al menos 360. */
export function createQr(qr: { amountCents: number; concept: string; numRef: number; seconds: number }) {
  return pey<{ id: string; qrString: string }>("/codi/qr", {
    amount: qr.amountCents / 100,
    concept: qr.concept.slice(0, 40),
    expiration: qr.seconds,
    numRef: String(qr.numRef % 10_000_000),
  });
}

/** Centavos pagados hasta ahora con un QR. */
export async function paidCents(qrId: string) {
  const { items } = await pey<{ items: { status: string; amount: number }[] }>(
    `/transaction/codi/qr/${encodeURIComponent(qrId)}`,
  );
  return items
    .filter((t) => t.status === "PAID")
    .reduce((sum, t) => sum + Math.round(t.amount * 100), 0);
}
