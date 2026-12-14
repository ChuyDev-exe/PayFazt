import { Suspense } from "react";

import { PasswordField } from "@/app/components/ui";
import { IconCheckCircle, IconChef } from "@/app/icons";
import { buttonPrimary } from "../(panel)/ui";

async function LoginError({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  if (!(await searchParams).error) return null;
  return (
    <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
      Contraseña incorrecta. Intenta de nuevo.
    </p>
  );
}

export default function Login({ searchParams }: PageProps<"/login">) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-stone-950 p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -right-24 -top-24 size-96 rounded-full bg-brand-500/30 blur-3xl" />
        <div className="absolute -bottom-32 -left-24 size-96 rounded-full bg-rose-500/20 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-white/10 text-white ring-1 ring-white/15 backdrop-blur">
            <IconChef className="size-6" />
          </span>
          <div>
            <p className="text-lg font-bold tracking-tight">Codi POS</p>
            <p className="text-xs text-white/60">Restaurante</p>
          </div>
        </div>

        <div className="relative my-auto max-w-md">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-300">
            Punto de venta
          </p>
          <h1 className="mt-3 text-4xl font-bold leading-tight tracking-tight">
            Toda tu operación en un solo lugar.
          </h1>
          <p className="mt-4 text-white/70">
            Mesas, pedidos, Cobros con CoDi, menú, inventario y el plano de tu salón.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-white/80">
            {["Pedidos desde cada mesa", "Cobro con CoDi o en caja", "Diseñador visual del salón"].map(
              (item) => (
                <li key={item} className="flex items-center gap-3">
                  <span className="grid size-6 place-items-center rounded-full bg-emerald-400/20 text-emerald-300">
                    <IconCheckCircle className="size-4" />
                  </span>
                  {item}
                </li>
              ),
            )}
          </ul>
        </div>

        <p className="relative text-xs text-white/40">Codi POS · Hecho para tu restaurante</p>
      </section>

      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-rose-500 text-white shadow-lg shadow-brand-500/25">
              <IconChef className="size-6" />
            </span>
            <div>
              <p className="text-lg font-bold tracking-tight text-stone-900">Codi POS</p>
              <p className="text-xs text-stone-500">Restaurante</p>
            </div>
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-stone-900">Bienvenido</h2>
          <p className="mt-1 text-stone-500">Escribe la contraseña del personal para entrar.</p>

          <form action="/api/login" method="post" className="mt-6 flex flex-col gap-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-stone-600">Contraseña</span>
              <PasswordField />
            </label>
            <Suspense>
              <LoginError searchParams={searchParams} />
            </Suspense>
            <button className={`${buttonPrimary} w-full`}>Entrar al panel</button>
          </form>

          <p className="mt-6 text-center text-xs text-stone-400">
            Acceso exclusivo para el personal del restaurante.
          </p>
        </div>
      </section>
    </main>
  );
}
