// Cliente de la API de CoDi de pey (https://docs.pey.mx).

/** No se pudo llegar a pey: casi siempre es que no hay internet. */
export class NoConnection extends Error {}

async function pey<T>(path: string, body?: object): Promise<T> {
  // Un espacio o salto de línea pegado con la llave hace que fetch falle como si no hubiera internet.
  const key = process.env.PEY_API_KEY?.trim();
  if (!key) throw new Error("falta PEY_API_KEY en el servidor");
  const res = await fetch((process.env.PEY_API_URL ?? "https://api.pey.mx") + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  }).catch((cause) => {
    throw new NoConnection("No hay conexión con pey", { cause });
  });
  if (!res.ok) {
    const text = await res.text();
    let detail = text.slice(0, 120);
    try {
      detail = JSON.parse(text).error?.message ?? detail;
    } catch {}
    throw new Error(`pey respondió ${res.status}: ${detail}`);
  }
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

/** Manda el cobro de CoDi a la app del banco del celular; no hay QR que escanear. */
export function sendPush(p: { amountCents: number; phone: string; concept: string; numRef: number; seconds: number }) {
  return pey<{ transactionId: string; codiId: string }>("/codi/pn", {
    amount: p.amountCents / 100,
    phoneNumber: p.phone,
    concept: p.concept.slice(0, 40),
    expiration: p.seconds,
    numRef: String(p.numRef % 10_000_000),
  });
}

/** Si ya se pagó un cobro mandado al celular. */
export async function pushPaid(transactionId: string) {
  const { status } = await pey<{ status: string }>(`/transaction/${encodeURIComponent(transactionId)}`);
  return status === "PAID";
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
