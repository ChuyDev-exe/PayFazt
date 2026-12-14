import { checkPassword, startSession } from "@/Libs/Auth";

export async function POST(request: Request) {
  const password = (await request.formData()).get("password");
  const ok = checkPassword(String(password));
  if (ok) await startSession();
  return new Response(null, { status: 303, headers: { Location: ok ? "/" : "/login?error=1" } });
}
