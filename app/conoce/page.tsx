import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { IconChart, IconPhone, IconQr, IconUsers, IconWallet } from "@/app/icons";

import { Motion } from "./motion";
import { BigWord, Browser, Check, cta, ctaSecondary, Device, display, Footer, h2, Header, type ScreenProps, Statement, Step, StoryWords } from "./parts";

export const metadata = {
  title: { absolute: "QRico · Pide y paga desde la mesa" },
  description:
    "Punto de venta para restaurantes: una pantalla en cada mesa, cobro con CoDi, pedidos para llevar y un panel que se actualiza solo.",
};

function Feature({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div data-reveal className="border-t-2 border-stone-900 pt-5">
      <h3 className={`${display.className} flex items-center gap-3 text-2xl font-extrabold tracking-tight text-stone-900`}>
        <span className="text-brand-600">{icon}</span> {title}
      </h3>
      <p className="mt-2 max-w-md text-lg leading-relaxed text-stone-600">{children}</p>
    </div>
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
      <p className="mt-6 font-semibold text-brand-400">{label}</p>
      <h3 className={`${display.className} mt-1 text-2xl font-extrabold tracking-tight text-white`}>{title}</h3>
      <p className="mt-1 text-lg text-stone-300">{text}</p>
    </li>
  );
}

/** Dibujo genérico de una terminal de cobro; no reproduce el equipo de ninguna marca. */
function Terminal() {
  return (
    <div aria-hidden="true" className="flex h-44 w-24 flex-col gap-2 rounded-2xl bg-stone-800 p-2 shadow-xl shadow-stone-900/20 ring-1 ring-stone-700">
      <div className="grid flex-1 place-items-center rounded-lg bg-stone-100 text-sm font-bold tabular-nums text-stone-800">$500.00</div>
      <div className="grid grid-cols-3 gap-1.5">
        {Array.from({ length: 12 }, (_, i) => <span key={i} className="h-3 rounded-sm bg-stone-600" />)}
      </div>
    </div>
  );
}

// Tarifas públicas consultadas el 19 de diciembre de 2026, sin promociones. Lo que llega de una cuenta de $500:
// Clip: 500 − (500 × 2.99 % + 1) × 1.16 = 481.50. Mercado Pago Point: 500 − 500 × 3.5 % × 1.16 = 479.70.
const comparison = [
  {
    name: "QRico", arrives: "$500.00", fee: "0 % de comisión con CoDi",
    facts: [
      ["Qué es", "Una pantalla en cada mesa, con tu menú, el pedido y la cuenta"],
      ["Quién toma el pedido", "Tu cliente, desde la mesa"],
      ["Cuándo tienes el dinero", "Al momento, directo en tu cuenta de banco"],
      ["¿Acepta tarjeta?", "No. Si alguien la prefiere, le cobras en caja con tu terminal"],
    ],
  },
  {
    name: "Clip", arrives: "$481.50", fee: "2.99 % + $1 por cobro, más IVA",
    facts: [
      ["Qué es", "Una terminal para cobrar"],
      ["Quién toma el pedido", "Tu personal"],
      ["Cuándo tienes el dinero", "En 24 horas, o al momento en Clip Cuenta"],
      ["¿Acepta tarjeta?", "Sí"],
    ],
  },
  {
    name: "Mercado Pago Point", arrives: "$479.70", fee: "3.5 % por cobro, más IVA",
    facts: [
      ["Qué es", "Una terminal para cobrar"],
      ["Quién toma el pedido", "Tu personal"],
      ["Cuándo tienes el dinero", "Al momento, en tu cuenta de Mercado Pago"],
      ["¿Acepta tarjeta?", "Sí"],
    ],
  },
];

/** En escritorio las tres tarjetas comparten renglones para que cada dato quede a la misma altura. */
function Comparison() {
  return (
    <div className="mt-10 grid gap-5 lg:grid-cols-3">
      {comparison.map(({ name, arrives, fee, facts }, i) => (
        <article
          key={name}
          data-reveal
          data-hover
          className={`grid rounded-3xl border p-6 lg:row-span-7 lg:grid-rows-subgrid lg:gap-y-0 ${i ? "border-stone-200 bg-white" : "border-brand-500 bg-brand-500"}`}
        >
          <h3 className={`${display.className} text-xl font-extrabold tracking-tight text-stone-950`}>{name}</h3>
          <div className="my-6 grid h-48 place-items-center">
            {i ? <Terminal /> : <Device src="/landing/mesa-menu.png" alt="Pantalla de la mesa con el menú y el pedido" className="w-full max-w-72" />}
          </div>
          <div className="pb-6">
            <p className={i ? "text-sm text-stone-600" : "text-sm text-stone-950"}>De $500 te llegan</p>
            <p data-count className={`${display.className} text-5xl font-extrabold tracking-tight tabular-nums text-stone-950`}>{arrives}</p>
            <p className="mt-2 font-semibold text-stone-950">{fee}</p>
          </div>
          <dl className="grid lg:row-span-4 lg:grid-rows-subgrid">
            {facts.map(([label, value]) => (
              <div key={label} className={`border-t py-3 ${i ? "border-stone-200" : "border-stone-950/20"}`}>
                <dt className={`text-sm ${i ? "text-stone-600" : "text-stone-950"}`}>{label}</dt>
                <dd className="font-medium text-stone-950">{value}</dd>
              </div>
            ))}
          </dl>
        </article>
      ))}
    </div>
  );
}

/** Presentación pública de QRico; quien no ha iniciado sesión la ve en la raíz. */
export default function Landing() {
  return (
    <Motion className="overflow-x-clip bg-cream-50">
      <Header />

      <main>
        <section className="relative isolate overflow-clip">
          <BigWord className="-bottom-[6vw] left-0 text-brand-100">Pide y paga</BigWord>
          <div className="pointer-events-none absolute inset-0 -z-20 bg-[radial-gradient(60%_50%_at_85%_0%,rgb(249_115_22/0.16),transparent),radial-gradient(40%_40%_at_0%_100%,rgb(244_63_94/0.08),transparent)]" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-14 lg:grid-cols-[1fr_1.1fr] lg:pb-40 lg:pt-20">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white px-3 py-1 text-sm font-medium text-brand-700">
                <IconQr className="size-4" /> Cobro con CoDi integrado
              </p>
              <h1 className={`${display.className} mt-5 text-4xl font-extrabold leading-[1.05] tracking-tight text-stone-900 sm:text-6xl`}>
                Tus clientes piden y pagan <span className="text-brand-600">desde la mesa.</span>
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-stone-600">
                QRico pone una pantalla táctil en cada mesa. Tus clientes ven el menú con fotos, ordenan, dividen
                la cuenta y pagan con la app de su banco. Tú lo ves todo en vivo en el panel.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#como-funciona" className={cta}>Ver cómo funciona</a>
                <Link href="/login" className={ctaSecondary}>Entrar al panel</Link>
              </div>
            </div>
            <div data-hero className="relative pb-10 lg:pb-0">
              <div data-hero-panel className="ml-auto w-[88%]">
                <Browser src="/landing/panel-salon.png" alt="Panel de QRico con el plano del salón" />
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

        <Statement>Nadie debería esperar al mesero para pedir, ni levantar la mano para pagar.</Statement>

        <section id="como-funciona" data-story className="scroll-mt-20 story:h-[520svh] story:scroll-mt-0">
          <div className="mx-auto flex max-w-6xl flex-col px-5 py-20 story:sticky story:top-0 story:h-svh story:pb-6 story:pt-20 story:lg:pt-24">
            <StoryWords words={["Pide", "Divide", "Propina", "Paga", "Efectivo", "Listo"]} />
            <h2 className={`${h2} story:max-lg:text-2xl story:lg:text-4xl`}>Así de fácil, desde la mesa</h2>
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

        <section id="para-llevar" data-pan className="relative isolate scroll-mt-20 bg-stone-950 text-stone-300 max-lg:overflow-clip story:h-[420svh] story:scroll-mt-0">
          <div className="story:sticky story:top-0 story:flex story:h-svh story:items-center story:relative story:isolate story:overflow-hidden story:pt-16">
            <BigWord className="bottom-0 left-0 text-stone-900">Para llevar</BigWord>
            <div data-track className="mx-auto max-w-6xl px-5 py-20 story:mx-0 story:flex story:w-max story:max-w-none story:items-center story:gap-12 story:px-[max(1.25rem,calc((100vw-70rem)/2))] story:py-0 story:lg:gap-24">
              <div className="story:w-[min(84vw,32rem)] story:shrink-0">
                <h2 className={`${h2} text-white!`}>Pedidos para llevar, sin filas</h2>
                <p className="mt-3 text-lg">Una pantalla en la entrada atiende a cada cliente, uno tras otro.</p>
                <ul className="mt-6 grid gap-3">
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

        <section id="panel" className="relative isolate scroll-mt-16 overflow-clip py-24">
          <BigWord className="left-0 top-64 text-cream-200 sm:top-[34rem]">En vivo</BigWord>
          <div className="mx-auto max-w-6xl px-5">
            <h2 className={h2}>Todo tu restaurante en un panel</h2>
            <p className="mt-3 max-w-2xl text-lg text-stone-600">
              Desde cualquier navegador, sin recargar: cada pedido y cada pago aparecen al instante.
            </p>
            <div data-tilt className="mt-10">
              <Browser src="/landing/panel-cocina.png" alt="Pedidos para llevar en el panel de cocina" />
            </div>
            <div className="mt-16 grid gap-x-12 gap-y-10 sm:grid-cols-2">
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
              <Browser src="/landing/panel-reportes.png" alt="Reportes de ventas de QRico" />
            </div>
          </div>
        </section>

        <section id="comparacion" className="relative isolate scroll-mt-16 overflow-clip bg-cream-100 py-24">
          <BigWord className="-top-[3vw] left-[45vw] text-cream-200">0 %</BigWord>
          <div className="mx-auto max-w-6xl px-5">
            <h2 className={h2}>De una cuenta de $500, te llegan $500</h2>
            <p className="mt-3 max-w-2xl text-lg text-stone-600">
              Cobrar con CoDi no tiene comisión. Una terminal descuenta la suya en cada pago con tarjeta.
            </p>
            <Comparison />
            <p className="mt-6 max-w-3xl text-sm leading-relaxed text-stone-600">
              Tarifas públicas de un pago de contado, sin promociones ni meses sin intereses, consultadas el 19 de
              diciembre de 2026 en{" "}
              <a className="underline hover:text-stone-900" href="https://www.clip.mx/como-funciona-clip/calculadora-clip">Clip</a>,{" "}
              <a className="underline hover:text-stone-900" href="https://www.mercadopago.com.mx/ayuda/cuanto-cuesta-recibir-pagos-con-point_2609">Mercado Pago</a> y{" "}
              <a className="underline hover:text-stone-900" href="https://www.banxico.org.mx/sistemas-de-pago/codi-cobro-digital-banco-me.html">Banco de México</a>.
              Pueden cambiar. Las terminales son dibujos ilustrativos; Clip y Mercado Pago son marcas de sus dueños.
            </p>
          </div>
        </section>

        <section id="instalacion" className="relative isolate scroll-mt-16 overflow-clip bg-white py-28">
          <BigWord className="-bottom-[4vw] left-0 text-stone-100">4 8 2 1</BigWord>
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-2">
            <div>
              <h2 className={h2}>Una pantalla nueva en un minuto</h2>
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

        <section className="bg-brand-500 py-28 sm:py-36">
          <div className="mx-auto max-w-6xl px-5">
            <h2 data-reveal className={`${display.className} text-5xl font-extrabold leading-none tracking-tight text-stone-950 sm:text-7xl lg:text-8xl`}>
              Menos espera, más mesas atendidas
            </h2>
            <div data-reveal className="mt-10 flex flex-wrap items-center justify-between gap-6">
              <p className="max-w-xl text-xl leading-relaxed text-stone-950">
                Tus clientes piden y pagan sin esperar al mesero. Tu equipo se dedica a cocinar y atender.
              </p>
              <Link href="/login" className="rounded-xl bg-stone-950 px-5 py-3 font-semibold text-white transition hover:bg-stone-800">
                Entrar al panel
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </Motion>
  );
}
