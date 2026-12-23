import { Motion } from "../conoce/motion";
import { BigWord, ctaSecondary, display, Footer, h2, Header } from "../conoce/parts";

export const metadata = {
  title: "Quiénes somos",
  description: "Quién hace QRico, el punto de venta para restaurantes con una pantalla en cada mesa y cobro con CoDi.",
};

const work = [
  ["Tata Consultancy Services", "Ingeniero de software full-stack en Java, para aplicaciones bancarias"],
  ["AdagIO", "Desarrollo web y dispositivos embebidos, por su cuenta"],
  ["Continental R&D Guadalajara", "De trainee a ingeniero de software, en módulos para autos"],
];

const links = [
  ["Portafolio", "https://jesusvelez.xyz"],
  ["LinkedIn", "https://www.linkedin.com/in/jesus-velez-soto-28ab11156/"],
  ["GitHub", "https://github.com/ChuyDev-exe"],
];

/** Quién hace QRico. Los datos salen de jesusvelez.xyz. */
export default function About() {
  return (
    <Motion className="flex min-h-dvh flex-col overflow-x-clip bg-cream-50">
      <Header current="/quienes-somos" />

      <main className="flex-1">
        <section className="relative isolate overflow-clip pb-[20vw] pt-16 sm:pt-24">
          <BigWord className="-bottom-[6vw] left-0 text-brand-100">Nosotros</BigWord>
          <div className="mx-auto max-w-6xl px-5">
            <p className="text-xl font-semibold text-brand-700">Quiénes somos</p>
            <h1 className={`${display.className} mt-3 max-w-4xl text-4xl font-extrabold leading-[1.05] tracking-tight text-stone-900 sm:text-6xl lg:text-7xl`}>
              Hacemos la pantalla y todo lo que hay detrás.
            </h1>
            <p className="mt-6 max-w-2xl text-xl leading-relaxed text-stone-600">
              Queremos que en cualquier restaurante se pueda pedir y pagar desde la mesa, y que el dinero de cada cuenta
              llegue completo.
            </p>
          </div>
        </section>

        <section className="border-y border-stone-200/70 bg-white py-20" aria-labelledby="jesus">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 lg:grid-cols-2 lg:gap-20">
            <div data-reveal>
              <h2 id="jesus" className={h2}>Jesus Velez Soto</h2>
              <p className="mt-2 text-lg font-medium text-stone-600">Desarrollador full-stack y de sistemas embebidos</p>
              <p className="mt-6 text-lg leading-relaxed text-stone-700">
                Trabaja en los dos lados de QRico: las aplicaciones web y los microcontroladores con pantalla. En su
                blog escribe sobre ESP32, Zephyr y LVGL.
              </p>
              <ul className="mt-8 flex flex-wrap gap-3">
                {links.map(([label, href]) => (
                  <li key={href}><a href={href} className={ctaSecondary}>{label}</a></li>
                ))}
              </ul>
            </div>
            <div data-reveal>
              <h3 className="font-semibold text-stone-600">Dónde ha trabajado</h3>
              <ul className="mt-3 border-b border-stone-200">
                {work.map(([place, role]) => (
                  <li key={place} className="border-t border-stone-200 py-4">
                    <p className="text-lg font-semibold text-stone-900">{place}</p>
                    <p className="text-stone-600">{role}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20">
          <h2 className={h2}>Dónde estamos</h2>
          <p className="mt-4 max-w-2xl text-xl leading-relaxed text-stone-600">
            Las pantallas y el panel ya funcionan. Si quieres probar QRico en tu restaurante,{" "}
            <a href="mailto:jesus@jesusvelez.xyz" className="font-semibold text-stone-900 underline decoration-brand-500 decoration-2 underline-offset-4 hover:decoration-stone-900">
              escríbenos
            </a>
            .
          </p>
        </section>
      </main>

      <Footer current="/quienes-somos" />
    </Motion>
  );
}
