import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import { FloorPlan, type FloorTable } from "@/app/components/floor-plan";
import { PasswordField } from "@/app/components/ui";
import { display } from "@/app/conoce/parts";
import { buttonPrimary } from "../(panel)/ui";

export const metadata = { title: "Entrar" };

// Salón de ejemplo: aquí todavía no hay sesión, así que no se muestran datos reales.
const sample: FloorTable[] = (
  [
    ["Mesa 1", 70, 70, 130, 130, "round", 4, "open", "Pidiendo", "$181.50"],
    ["Mesa 2", 290, 70, 130, 130, "round", 4, "free", "Libre"],
    ["Mesa 3", 510, 70, 130, 130, "round", 2, "paying", "Pagando", "$489.00"],
    ["Mesa 4", 70, 290, 220, 120, "square", 6, "cash", "Efectivo", "$312.00"],
    ["Mesa 5", 400, 290, 220, 120, "square", 6, "open", "Pidiendo", "$96.00"],
    ["Terraza 1", 740, 70, 150, 150, "round", 5, "free", "Libre"],
    ["Terraza 2", 740, 290, 150, 150, "round", 5, "open", "Asignada"],
    ["Privado", 70, 490, 360, 110, "square", 10, "free", "Libre"],
  ] as const
).map(([name, x, y, w, h, shape, seats, tone, caption, amount], id) => ({
  id, name, x, y, w, h, shape, seats, tone, caption, amount,
}));

async function LoginError({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  if (!(await searchParams).error) return null;
  return (
    <p id="login-error" role="alert" className="text-sm font-medium text-rose-700">
      Esa contraseña no es correcta. Revísala y vuelve a intentar.
    </p>
  );
}

export default function Login({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex min-h-dvh flex-col bg-white lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <section className="relative overflow-hidden bg-brand-500 px-6 py-6 text-stone-950 lg:p-12">
        <Image src="/brand/qrico-logo-naranja.svg" alt="QRico" width={184} height={44} className="h-10 w-auto" priority />
        <h2 className={`${display.className} mt-5 max-w-xl text-balance text-2xl font-extrabold leading-[1.05] tracking-tight sm:text-4xl lg:mt-16 lg:text-6xl`}>
          Todo el salón a la vista
        </h2>
        <p className="mt-5 hidden max-w-md text-lg lg:block">
          Qué mesa está pidiendo, cuál ya paga y cuál sigue libre.
        </p>
        <div aria-hidden="true" className="absolute left-12 top-[26rem] hidden w-[60rem] rounded-2xl bg-white p-4 shadow-lift lg:block">
          <FloorPlan tables={sample} />
        </div>
      </section>

      <section className="flex grow justify-center px-6 py-10 lg:items-center">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900">Entrar al panel</h1>
          <form action="/api/login" method="post" className="mt-6 flex flex-col gap-4">
            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-stone-700">
                Contraseña del personal
              </label>
              <PasswordField describedBy="login-error" />
            </div>
            <Suspense>
              <LoginError searchParams={searchParams} />
            </Suspense>
            <button className={`${buttonPrimary} min-h-12 w-full text-base`}>Entrar</button>
          </form>
          <p className="mt-6 text-sm text-stone-500">
            ¿No la tienes? Pídesela a quien administra el restaurante.
          </p>
          <Link
            href="/conoce"
            className="mt-8 inline-block text-sm font-medium text-stone-600 underline decoration-stone-300 underline-offset-4 transition-colors hover:text-stone-900"
          >
            Conocer QRico
          </Link>
        </div>
      </section>
    </main>
  );
}
