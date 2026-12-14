import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";

export const SESSION_COOKIE = "session";
const SESSION_SECONDS = 12 * 60 * 60;

const sha256 = (text: string) => createHash("sha256").update(text).digest();
const equal = (a: string, b: string) => timingSafeEqual(sha256(a), sha256(b));
// La contraseña firma la sesión: cambiarla cierra todas las sesiones.
const sign = (expires: string) => createHmac("sha256", process.env.ADMIN_PASSWORD!).update(expires).digest("hex");

/** Sin ADMIN_PASSWORD nadie entra. */
export function checkPassword(password: string) {
  return !!process.env.ADMIN_PASSWORD && equal(password, process.env.ADMIN_PASSWORD);
}

export async function startSession() {
  const expires = String(Date.now() + SESSION_SECONDS * 1000);
  // Sin `secure`: en la red local del restaurante el POS corre por http.
  (await cookies()).set(SESSION_COOKIE, `${expires}.${sign(expires)}`, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export function isStaff(session: string | undefined) {
  if (!process.env.ADMIN_PASSWORD || !session) return false;
  const [expires, signature = ""] = session.split(".");
  return equal(signature, sign(expires)) && Number(expires) > Date.now();
}

export async function requireStaff() {
  // Los datos del panel se leen al momento, nunca al precargar enlaces.
  await connection();
  if (!isStaff((await cookies()).get(SESSION_COOKIE)?.value)) redirect("/login");
}
