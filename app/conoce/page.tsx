import { Montserrat } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { IconChart, IconCheck, IconChef, IconDevices, IconPhone, IconQr, IconUsers, IconWallet } from "@/app/icons";

import { Motion } from "./motion";

export const metadata = {
  title: { absolute: "EatFast · Pide y paga desde la mesa" },
  description:
    "Punto de venta para restaurantes: una pantalla en cada mesa, cobro con CoDi, pedidos para llevar y un panel que se actualiza solo.",
};

const display = Montserrat({ subsets: ["latin"], weight: ["600", "700", "800"] });

/** Captura real de la pantalla del ESP32 (800×480) dentro de su marco. */
function Device({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  return (
    <div className={`rounded-[22px] bg-stone-900 p-3 shadow-2xl shadow-stone-900/30 ring-1 ring-stone-700 sm:p-4 ${className}`}>
      <div className="overflow-hidden rounded-md">
        <Image src={src} alt={alt} width={800} height={480} className="w-full" unoptimized />
      </div>
    </div>
  );
}

function Browser({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-2xl bg-white shadow-2xl shadow-stone-900/20 ring-1 ring-stone-200 ${className}`}>
      <div className="flex h-9 items-center gap-1.5 border-b border-stone-200 bg-stone-100 px-3" aria-hidden="true">
        <span className="size-2.5 rounded-full bg-stone-300" />
        <span className="size-2.5 rounded-full bg-stone-300" />
        <span className="size-2.5 rounded-full bg-stone-300" />
      </div>
      <Image src={src} alt={alt} width={1920} height={1200} sizes="(min-width: 1024px) 900px, 100vw" />
    </div>
  );
}

function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-rose-500 text-white shadow-md shadow-brand-500/30">
        <IconChef className="size-5" />
      </span>
      <span className={`${display.className} text-lg font-extrabold tracking-tight text-stone-900`}>EatFast</span>
    </span>
  );
}

function Feature({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div data-reveal className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-soft">
      <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600">{icon}</span>
      <h3 className="mt-3 font-semibold text-stone-900">{title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-stone-600">{children}</p>
    </div>
  );
}

type ScreenProps = { label: string; title: string; text: string; src: string; alt: string };

// El equipo cabe completo aunque la ventana sea baja (la captura es de 5:3).
const fit = "story:mx-auto story:w-full story:max-w-[calc((100svh-22rem)*1.6)] story:lg:max-w-[calc((100svh-15rem)*1.6)]";

/** Paso de la mesa: con scroll, todos ocupan el mismo lugar y cada captura entra sobre la anterior. */
function Step({ label, title, text, src, alt }: ScreenProps) {
  return (
    <li
      data-step
      className="group flex flex-col gap-4 story:absolute story:inset-0 story:justify-center story:gap-6 story:lg:grid story:lg:grid-cols-[1fr_2fr] story:lg:items-center story:lg:gap-10"
    >
      <div data-shot className={`story:group-not-first:[clip-path:inset(100%_0_0_0)] ${fit}`}>
        <Device src={src} alt={alt} />
      </div>
      <div data-copy className="story:group-not-first:opacity-0 story:lg:-order-1">
        <p className="font-semibold text-brand-600">{label}</p>
        <h3 className={`${display.className} mt-1 text-2xl font-extrabold tracking-tight text-stone-900 sm:text-3xl story:lg:text-4xl`}>{title}</h3>
        <p className="mt-2 text-lg text-stone-600 story:lg:mt-4 story:lg:text-xl">{text}</p>
      </div>
    </li>
  );
}

/** Pantalla para llevar: con scroll, pasan de lado una tras otra. */
function Slide({ label, title, text, src, alt, children }: ScreenProps & { children?: ReactNode }) {
  return (
    <li data-slide className="story:w-[min(84vw,46rem,calc((100svh-17rem)*1.6))] story:shrink-0">
      <div data-shot className="relative">
        <Device src={src} alt={alt} />
        {children}
      </div>
      <p className="mt-6 font-semibold text-brand-600">{label}</p>
      <h3 className={`${display.className} mt-1 text-2xl font-extrabold tracking-tight text-stone-900`}>{title}</h3>
      <p className="mt-1 text-lg text-stone-600">{text}</p>
    </li>
  );
}

function Check({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700">
        <IconCheck className="size-3.5" />
      </span>
      <span>{children}</span>
    </li>
  );
}

const h2 = `${display.className} text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl`;
const cta =
  "inline-flex items-center justify-center rounded-xl bg-brand-600 px-5 py-3 font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700";
const ctaSecondary =
  "inline-flex items-center justify-center rounded-xl border border-stone-200 bg-white px-5 py-3 font-semibold text-stone-700 shadow-sm transition hover:bg-stone-50";

/** Presentación pública de EatFast; quien no ha iniciado sesión la ve en la raíz. */
export default function Landing() {
  return (
    <Motion className="overflow-x-clip bg-cream-50">
      <header className="sticky top-0 z-20 border-b border-stone-200/70 bg-cream-50/90 backdrop-blur">
        <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <Logo />
          <div className="hidden items-center gap-6 text-sm font-medium text-stone-600 md:flex">
            <a href="#como-funciona" className="hover:text-stone-900">Cómo funciona</a>
            <a href="#para-llevar" className="hover:text-stone-900">Para llevar</a>
            <a href="#panel" className="hover:text-stone-900">Panel</a>
          </div>
          <Link href="/login" className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800">
            Entrar al panel
          </Link>
        </nav>
      </header>

      <main>
        <section className="relative">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_85%_0%,rgb(249_115_22/0.16),transparent),radial-gradient(40%_40%_at_0%_100%,rgb(244_63_94/0.08),transparent)]" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-14 lg:grid-cols-[1fr_1.1fr] lg:pt-20">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white px-3 py-1 text-sm font-medium text-brand-700">
                <IconQr className="size-4" /> Cobro con CoDi integrado
              </p>
              <h1 className={`${display.className} mt-5 text-4xl font-extrabold leading-[1.05] tracking-tight text-stone-900 sm:text-6xl`}>
                Tus clientes piden y pagan <span className="text-brand-600">desde la mesa.</span>
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-stone-600">
                EatFast pone una pantalla táctil en cada mesa. Tus clientes ven el menú con fotos, ordenan, dividen
                la cuenta y pagan con la app de su banco. Tú lo ves todo en vivo en el panel.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#como-funciona" className={cta}>Ver cómo funciona</a>
                <Link href="/login" className={ctaSecondary}>Entrar al panel</Link>
              </div>
            </div>
            <div data-hero className="relative pb-10 lg:pb-0">
              <div data-hero-panel className="ml-auto w-[88%]">
                <Browser src="/landing/panel-salon.png" alt="Panel de EatFast con el plano del salón" />
              </div>
              <div data-hero-device className="absolute -bottom-2 -left-2 w-[72%] sm:-left-6 lg:-bottom-16">
                <Device src="/landing/mesa-menu.png" alt="Pantalla de la mesa con el menú y el pedido" />
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-stone-200/70 bg-white">
          <ul className="mx-auto grid max-w-6xl gap-4 px-5 py-8 text-sm font-medium text-stone-700 sm:grid-cols-2 lg:grid-cols-4">
            <li className="flex items-center gap-2"><IconQr className="size-5 text-brand-600" /> Pago con CoDi: QR o al celular</li>
            <li className="flex items-center gap-2"><IconUsers className="size-5 text-brand-600" /> Cuenta dividida y propina</li>
            <li className="flex items-center gap-2"><IconWallet className="size-5 text-brand-600" /> Efectivo aunque no haya internet</li>
            <li className="flex items-center gap-2"><IconChart className="size-5 text-brand-600" /> Panel y reportes en tiempo real</li>
          </ul>
        </section>

        <section id="como-funciona" data-story className="scroll-mt-20 story:h-[520svh] story:scroll-mt-0">
          <div className="mx-auto flex max-w-6xl flex-col px-5 py-20 story:sticky story:top-0 story:h-svh story:pb-6 story:pt-20 story:lg:pt-24">
            <h2 className={`${h2} story:max-lg:text-2xl`}>Así de fácil, desde la mesa</h2>
            <p className="mt-3 max-w-2xl text-lg text-stone-600 story:max-lg:hidden">Nadie espera al mesero para pedir ni para pagar.</p>
            <div className="mt-4 hidden h-1 overflow-hidden rounded-full bg-stone-200 story:block" aria-hidden="true">
              <div data-progress className="h-full origin-left bg-brand-600" />
            </div>
            <ol className="relative mt-10 grid gap-10 sm:grid-cols-2 story:mt-4 story:block story:flex-1">
              <Step label="Paso 1" title="Pide a tu gusto" text="Quita ingredientes o agrega extras. El precio cambia al momento." src="/landing/mesa-platillo.png" alt="Tacos al pastor con opciones para quitar ingredientes y agregar extras" />
              <Step label="Paso 2" title="Divide la cuenta" text="Todo junto o cada quien elige lo que consumió." src="/landing/mesa-dividir.png" alt="Pantalla para elegir qué platillos paga cada quien" />
              <Step label="Paso 3" title="Elige la propina" text="Se calcula sola y ves el total antes de pagar." src="/landing/mesa-propina.png" alt="Pantalla de propina con 15 % elegido" />
              <Step label="Paso 4" title="Paga con CoDi" text="Escanea el QR desde la sección CoDi de la app de tu banco." src="/landing/mesa-qr.png" alt="QR de CoDi en la pantalla de la mesa" />
              <Step label="¿Sin CoDi?" title="Paga en efectivo" text="La pantalla avisa al personal y un mesero pasa a cobrar." src="/landing/mesa-efectivo.png" alt="Pantalla de pago en efectivo esperando confirmación" />
              <Step label="Al terminar" title="Revisa tu ticket" text="Consumo, propina y total. La mesa queda libre para el siguiente." src="/landing/mesa-ticket.png" alt="Ticket de la cuenta pagada" />
            </ol>
          </div>
        </section>

        <section id="para-llevar" data-pan className="scroll-mt-20 bg-white story:h-[420svh] story:scroll-mt-0">
          <div className="story:sticky story:top-0 story:flex story:h-svh story:items-center story:overflow-hidden story:pt-16">
            <div data-track className="mx-auto max-w-6xl px-5 py-20 story:mx-0 story:flex story:w-max story:max-w-none story:items-center story:gap-12 story:px-[max(1.25rem,calc((100vw-70rem)/2))] story:py-0 story:lg:gap-24">
              <div className="story:w-[min(84vw,32rem)] story:shrink-0">
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-600">Para llevar</p>
                <h2 className={`${h2} mt-2`}>Pedidos para llevar, sin filas</h2>
                <p className="mt-3 text-lg text-stone-600">Una pantalla en la entrada atiende a cada cliente, uno tras otro.</p>
                <ul className="mt-6 grid gap-3 text-stone-700">
                  <Check>Elige, escribe su celular y paga con QR, con el cobro en su celular o en caja.</Check>
                  <Check>Recibe su número de orden y un QR para seguir el avance desde su celular.</Check>
                  <Check>La cocina solo ve lo que ya se pagó y marca cuando está listo.</Check>
                </ul>
              </div>
              <ol className="mt-16 grid gap-10 sm:grid-cols-2 story:mt-0 story:flex story:gap-12 story:lg:gap-24">
                <Slide label="Paso 1" title="Elige cómo pagar" text="Con QR en la pantalla, con el cobro en su celular o en caja." src="/landing/llevar-pagar.png" alt="Teclado para el celular y tres formas de pago" />
                <Slide label="Paso 2" title="Paga con su número de orden" text="Ve su orden, lo que pidió y el total junto al QR." src="/landing/llevar-qr.png" alt="QR de pago de la orden 127" />
                <Slide label="Paso 3" title="Sigue su pedido desde el celular" text="Escanea el QR y ve cuándo está listo." src="/landing/llevar-confirmacion.png" alt="Pantalla para llevar con el número de orden">
                  <div data-phone className="absolute -bottom-6 -right-2 w-[27%] rounded-[18px] bg-stone-900 p-1 shadow-2xl sm:rounded-[26px] sm:p-1.5 lg:-right-10">
                    <Image src="/landing/llevar-celular.png" alt="Seguimiento del pedido en el celular" width={780} height={1120} className="rounded-[14px] sm:rounded-[20px]" />
                  </div>
                </Slide>
                <Slide label="Paso 4" title="Agrega algo más" text="Lo ya pagado queda aparte: solo paga lo nuevo." src="/landing/llevar-extra.png" alt="Pedido con platillos pagados y un flan por pagar" />
              </ol>
            </div>
          </div>
        </section>

        <section id="panel" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
          <h2 className={h2}>Todo tu restaurante en un panel</h2>
          <p className="mt-3 max-w-2xl text-lg text-stone-600">
            Desde cualquier navegador, sin recargar: cada pedido y cada pago aparecen al instante.
          </p>
          <div data-tilt className="mt-10">
            <Browser src="/landing/panel-cocina.png" alt="Pedidos para llevar en el panel de cocina" />
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Feature icon={<IconUsers className="size-5" />} title="Plano del salón">
              Diseña tu salón y ve qué mesas están libres, pidiendo o pagando.
            </Feature>
            <Feature icon={<IconWallet className="size-5" />} title="Cobra como quieras">
              QR para varios comensales a la vez, cobro al celular, efectivo, descuentos y cancelaciones.
            </Feature>
            <Feature icon={<IconPhone className="size-5" />} title="Menú en minutos">
              Sube tu menú desde un CSV con fotos, ingredientes que se pueden quitar y extras con costo.
            </Feature>
            <Feature icon={<IconChart className="size-5" />} title="Reportes">
              Ventas del día, propinas, medios de pago y platillos más vendidos.
            </Feature>
          </div>
          <div data-tilt className="mt-10">
            <Browser src="/landing/panel-reportes.png" alt="Reportes de ventas de EatFast" />
          </div>
        </section>

        <section className="bg-white py-20">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-2">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-600">Instalación</p>
              <h2 className={`${h2} mt-2`}>Una pantalla nueva en un minuto</h2>
              <ul className="mt-6 grid gap-3 text-stone-700">
                <Check>Enciende la pantalla: muestra un código de 4 dígitos.</Check>
                <Check>En el panel, en Dispositivos, escribe el código y elige la mesa.</Check>
                <Check>Listo: la mesa ya puede pedir y pagar.</Check>
              </ul>
            </div>
            <div data-tilt>
              <Device src="/landing/mesa-vinculacion.png" alt="Pantalla mostrando su código de vinculación" />
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20">
          <div data-reveal className="rounded-3xl bg-stone-900 px-6 py-14 text-center text-white sm:px-12">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-rose-500">
              <IconDevices className="size-6" />
            </span>
            <h2 className={`${display.className} mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl`}>
              Menos espera, más mesas atendidas
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-stone-300">
              Tus clientes piden y pagan sin esperar al mesero. Tu equipo se dedica a cocinar y atender.
            </p>
            <Link href="/login" className={`${cta} mt-8`}>Entrar al panel</Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-stone-500">
          <Logo />
          <p>Punto de venta para restaurantes, con pago CoDi.</p>
        </div>
      </footer>
    </Motion>
  );
}
