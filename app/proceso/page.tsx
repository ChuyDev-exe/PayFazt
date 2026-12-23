import type { ReactNode } from "react";

import { Motion } from "../conoce/motion";
import { BigWord, Browser, Device, display, Footer, h2, Header, Step, StoryWords } from "../conoce/parts";

export const metadata = {
  title: "Cómo lo hicimos",
  description: "De la maqueta a la pantalla real: cómo se construyó QRico, día por día, del 9 al 15 de diciembre de 2026.",
};

function Day({ date, title, children, image }: { date: string; title: string; children: ReactNode; image?: ReactNode }) {
  return (
    <li data-reveal className="grid gap-6 border-t border-stone-300 py-10 lg:grid-cols-[9rem_1fr_1.2fr] lg:gap-10">
      <p className={`${display.className} text-2xl font-extrabold tracking-tight text-brand-600`}>{date}</p>
      <div>
        <h3 className={`${display.className} text-2xl font-extrabold tracking-tight text-stone-900`}>{title}</h3>
        <div className="mt-3 max-w-prose space-y-3 text-lg leading-relaxed text-stone-600">{children}</div>
      </div>
      {image}
    </li>
  );
}

const flow = [
  ["La pantalla pregunta", "Cada ESP32 habla solo con nuestro servidor. Nunca toca el banco ni decide si algo está pagado."],
  ["El servidor manda", "Guarda el pedido, calcula los montos en centavos y pide a pey el cobro de CoDi."],
  ["Tu cliente paga", "Aprueba el cobro en la app de su banco. Solo cuenta como pagado cuando llega la confirmación."],
  ["Todos se enteran", "La pantalla y el panel reciben el cambio en segundos, sin que nadie recargue."],
];

const problems = [
  ["¿Y si se va el internet?", "La cuenta no se queda atorada: la pantalla ofrece pagar en efectivo y el personal lo confirma."],
  ["¿Y si cancelan el QR y alguien lo paga de todos modos?", "Ese pago no se pierde: el servidor lo detecta y lo suma a la cuenta."],
  ["¿Y si dividen una cuenta con descuento?", "El descuento se reparte según lo que paga cada quien, y la suma cuadra al centavo."],
  ["¿Y si un cliente para llevar quiere algo más?", "Vuelve con su número de orden y su celular. Lo ya pagado queda cerrado y solo paga lo nuevo."],
];

/** Cómo se construyó QRico. Las fechas salen del historial del proyecto. */
export default function Process() {
  return (
    <Motion className="overflow-x-clip bg-cream-50">
      <Header current="/proceso" />

      <main>
        <section className="relative isolate overflow-clip pb-[22vw] pt-16 sm:pt-24">
          <BigWord className="-bottom-[5vw] left-0 text-brand-100">Siete días</BigWord>
          <div className="mx-auto max-w-6xl px-5">
            <h1 className={`${display.className} text-5xl font-extrabold leading-none tracking-tight text-stone-900 sm:text-7xl lg:text-8xl`}>
              Cómo lo hicimos
            </h1>
            <p className="mt-6 max-w-2xl text-xl leading-relaxed text-stone-600">
              Siete días, del primer commit a una pantalla que toma pedidos y cobra con CoDi.
            </p>
          </div>
        </section>

        <section id="maqueta" data-story className="border-t border-stone-200/70 bg-white story:h-[380svh]">
          <div className="mx-auto flex max-w-6xl flex-col px-5 py-20 story:sticky story:top-0 story:h-svh story:pb-6 story:pt-20 story:lg:pt-24">
            <StoryWords words={["Idea", "Menú", "Cobro", "CoDi"]} />
            <h2 className={`${h2} story:max-lg:text-2xl story:lg:text-4xl`}>De la maqueta a la pantalla</h2>
            <div className="mt-4 hidden h-1 overflow-hidden rounded-full bg-stone-200 story:block" aria-hidden="true">
              <div data-progress className="h-full origin-left bg-brand-600" />
            </div>
            <ol className="relative mt-10 grid gap-10 sm:grid-cols-2 story:mt-4 story:block story:flex-1">
              <Step label="Maqueta" title="Primero, el menú" text="Dibujamos la pantalla con los colores del panel: menú a un lado y pedido al otro." src="/landing/maqueta-menu.jpg" alt="Maqueta del menú con fotos y botones naranjas" />
              <Step label="En el ESP32" title="Así quedó" text="Captura de la pantalla real, de 800×480. Cambiaron los colores; la idea es la misma." src="/landing/mesa-menu.png" alt="Menú en la pantalla real con el pedido a la derecha" />
              <Step label="Maqueta" title="Luego, el cobro" text="Un QR grande y el total, sin nada más que distraiga." src="/landing/maqueta-qr.png" alt="Maqueta de la pantalla de cobro con el QR y el total" />
              <Step label="En el ESP32" title="Un QR que sí se lee" text="El código de CoDi es muy denso, así que le dimos todo el alto de la pantalla." src="/landing/mesa-qr.png" alt="QR de CoDi en la pantalla real" />
            </ol>
          </div>
        </section>

        <section id="dias" className="mx-auto max-w-6xl px-5 py-20">
          <h2 className={h2}>Día por día</h2>
          <ol className="mt-10">
            <Day date="9 dic" title="Empezamos">
              <p>El primer commit: un proyecto vacío y la idea de pedir y pagar sin levantarse de la mesa.</p>
            </Day>
            <Day
              date="10 dic"
              title="El salón toma forma"
              image={<Browser src="/landing/panel-diseno.png" width={1440} height={1000} alt="Diseñador del salón con mesas que se arrastran" />}
            >
              <p>El primer panel: mesas que se acomodan arrastrando, su estado en vivo, reportes y ajustes.</p>
            </Day>
            <Day
              date="14 dic"
              title="Las mesas cobran"
              image={<Device src="/landing/mesa-vinculacion.png" alt="Pantalla mostrando su código de vinculación" className="self-start" />}
            >
              <p>Conectamos las pantallas y el cobro con CoDi. Cada pantalla se vincula con un código de 4 dígitos.</p>
              <p>
                Ese mismo día pasamos la base de datos a la nube, agregamos el pago en efectivo y el menú que se
                importa desde un archivo.
              </p>
            </Day>
            <Day
              date="15 dic"
              title="También para llevar"
              image={<Device src="/landing/llevar-confirmacion.png" alt="Pantalla para llevar con el número de orden" className="self-start" />}
            >
              <p>
                Una pantalla que no es de ninguna mesa: cada cliente pide, paga y sigue su orden desde el celular. La
                cocina solo prepara lo que ya se pagó.
              </p>
            </Day>
          </ol>
        </section>

        <section id="por-dentro" className="border-y border-stone-200/70 bg-white py-20">
          <div className="mx-auto max-w-6xl px-5">
            <h2 className={h2}>Qué pasa cuando alguien paga</h2>
            <ol className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {flow.map(([title, text], i) => (
                <li key={title} data-reveal className="border-t-4 border-brand-500 pt-4">
                  <p className={`${display.className} text-4xl font-extrabold text-stone-900`}>{i + 1}</p>
                  <h3 className="mt-3 text-lg font-semibold text-stone-900">{title}</h3>
                  <p className="mt-1 leading-relaxed text-stone-600">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="problemas" className="mx-auto grid max-w-6xl gap-10 px-5 py-20 lg:grid-cols-[1fr_2fr]">
          <h2 className={h2}>Lo difícil fue lo que sale mal</h2>
          <dl>
            {problems.map(([question, answer]) => (
              <div key={question} data-reveal className="border-t border-stone-300 py-6">
                <dt className="text-xl font-semibold text-stone-900">{question}</dt>
                <dd className="mt-2 max-w-prose text-lg leading-relaxed text-stone-600">{answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="bg-brand-500 py-20">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-8 px-5">
            <h2 className={`${display.className} max-w-2xl text-3xl font-extrabold tracking-tight text-stone-950 sm:text-5xl`}>
              Míralo funcionando, paso a paso.
            </h2>
            <a href="/conoce#como-funciona" className="rounded-xl bg-stone-950 px-5 py-3 font-semibold text-white transition hover:bg-stone-800">
              Ver cómo funciona
            </a>
          </div>
        </section>
      </main>

      <Footer current="/proceso" />
    </Motion>
  );
}
