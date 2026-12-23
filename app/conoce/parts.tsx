import { Montserrat } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { IconCheck } from "@/app/icons";
import { FloatingHeader } from "./floating-header";

// Piezas que comparten la landing, /proceso y /quienes-somos.

export const display = Montserrat({ subsets: ["latin"], weight: ["600", "700", "800"] });

export const h2 = `${display.className} text-3xl font-extrabold tracking-tight text-stone-900 sm:text-5xl`;
export const cta =
  "inline-flex items-center justify-center rounded-xl bg-brand-600 px-5 py-3 font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700";
export const ctaSecondary =
  "inline-flex items-center justify-center rounded-xl border border-stone-200 bg-white px-5 py-3 font-semibold text-stone-700 shadow-sm transition hover:bg-stone-50";

/** Captura real de la pantalla del ESP32 (800×480) dentro de su marco. */
export function Device({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  return (
    <div className={`rounded-[22px] bg-stone-900 p-3 shadow-2xl shadow-stone-900/30 ring-1 ring-stone-700 sm:p-4 ${className}`}>
      <div className="overflow-hidden rounded-md">
        <Image src={src} alt={alt} width={800} height={480} className="w-full" unoptimized />
      </div>
    </div>
  );
}

export function Browser({ src, alt, width = 1920, height = 1200, className = "" }: {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  className?: string;
}) {
  return (
    <div className={`overflow-hidden rounded-2xl bg-white shadow-2xl shadow-stone-900/20 ring-1 ring-stone-200 ${className}`}>
      <div className="flex h-9 items-center gap-1.5 border-b border-stone-200 bg-stone-100 px-3" aria-hidden="true">
        <span className="size-2.5 rounded-full bg-stone-300" />
        <span className="size-2.5 rounded-full bg-stone-300" />
        <span className="size-2.5 rounded-full bg-stone-300" />
      </div>
      <Image src={src} alt={alt} width={width} height={height} sizes="(min-width: 1024px) 900px, 100vw" />
    </div>
  );
}

function Logo() {
  return (
    <Image src="/brand/qrico-logo.svg" alt="QRico" width={184} height={44} className="h-9 w-auto" priority />
  );
}

const pages = [
  ["/demo", "Demo"],
  ["/proceso", "Proceso"],
  ["/quienes-somos", "Nosotros"],
] as const;

type Page = (typeof pages)[number][0];

function PageLinks({ current }: { current?: Page }) {
  return pages.map(([href, label]) => (
    <Link
      key={href}
      href={href}
      aria-current={href === current ? "page" : undefined}
      className="underline-offset-8 hover:text-stone-900 aria-[current=page]:text-stone-900 aria-[current=page]:underline aria-[current=page]:decoration-brand-600 aria-[current=page]:decoration-2"
    >
      {label}
    </Link>
  ));
}

/** Sin `current` es la landing: sus secciones van primero en el menú. */
export function Header({ current }: { current?: Page }) {
  return (
    // La altura no cambia al flotar: solo se mueve con translate, para que la página no brinque.
    <FloatingHeader className="group sticky top-0 z-20 border-b border-stone-200/70 bg-cream-50/90 backdrop-blur transition-[padding,background-color,border-color] duration-300 data-floating:border-transparent data-floating:bg-transparent data-floating:px-3 data-floating:backdrop-blur-none sm:data-floating:px-5">
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 rounded-2xl border border-transparent px-5 py-3 transition-[translate,max-width,background-color,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-data-floating:max-w-5xl group-data-floating:translate-y-3 group-data-floating:border-stone-200/80 group-data-floating:bg-white/95 group-data-floating:shadow-lift group-data-floating:backdrop-blur motion-reduce:transition-none">
        {current ? <Link href="/conoce" aria-label="QRico, inicio"><Logo /></Link> : <Logo />}
        <div className="hidden items-center gap-6 text-sm font-medium text-stone-600 md:flex">
          {!current && (
            <>
              <a href="#como-funciona" className="hover:text-stone-900">Cómo funciona</a>
              <a href="#comparacion" className="hover:text-stone-900">Comparación</a>
            </>
          )}
          <PageLinks current={current} />
        </div>
        <Link href="/login" className="shrink-0 rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800">
          Entrar al panel
        </Link>
      </nav>
    </FloatingHeader>
  );
}

/** Palabra enorme de fondo: es adorno y se desliza con el scroll. Va dentro de una sección `relative isolate overflow-clip`. */
export function BigWord({ children, className }: { children: string; className: string }) {
  return (
    <p
      data-big
      aria-hidden="true"
      className={`${display.className} pointer-events-none absolute -z-10 select-none whitespace-nowrap text-[30vw] font-extrabold leading-none tracking-tighter ${className}`}
    >
      {children}
    </p>
  );
}

/** Una palabra enorme por cada `Step`, detrás del equipo; sin animación no salen. */
export function StoryWords({ words }: { words: string[] }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-[calc(50%-50vw)] inset-y-0 -z-10 hidden select-none overflow-clip story:block">
      {words.map((word, i) => (
        <span
          key={i}
          data-story-word
          className={`${display.className} absolute bottom-[2svh] left-[2vw] whitespace-nowrap text-[23vw] font-extrabold leading-none tracking-tighter text-cream-200 not-first:opacity-0`}
        >
          {word}
        </span>
      ))}
    </div>
  );
}

/** Frase grande que se llena palabra por palabra al bajar. */
export function Statement({ children }: { children: string }) {
  return (
    <section className="bg-brand-500 py-28 sm:py-40">
      <p data-fill className={`${display.className} mx-auto max-w-6xl px-5 text-4xl font-extrabold leading-[1.1] tracking-tight text-stone-950 sm:text-6xl lg:text-7xl`}>
        {children.split(" ").map((word, i) => <span key={i}>{word} </span>)}
      </p>
    </section>
  );
}

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="font-semibold text-white">{title}</h2>
      <ul className="mt-4 grid gap-2.5 [&_a]:underline-offset-4 [&_a:hover]:text-white [&_a:hover]:underline">{children}</ul>
    </div>
  );
}

export function Footer({ current }: { current?: Page }) {
  const landing = current ? "/conoce" : "";
  return (
    <footer className="overflow-clip bg-stone-950 text-stone-300">
      <div className="mx-auto max-w-6xl px-5 pt-20">
        <div className="grid gap-12 lg:grid-cols-[1.2fr_2fr]">
          <div>
            <p className={`${display.className} max-w-sm text-3xl font-extrabold leading-tight tracking-tight text-white`}>
              Pide y paga desde la mesa.
            </p>
            <p className="mt-4 max-w-sm leading-relaxed">
              Punto de venta para restaurantes: una pantalla en cada mesa, pedidos para llevar y un panel en vivo.
            </p>
            <a href="mailto:jesus@jesusvelez.xyz" className="mt-6 inline-flex rounded-xl bg-brand-500 px-5 py-3 font-semibold text-stone-950 transition hover:bg-brand-400">
              Pruébalo en tu restaurante
            </a>
          </div>
          <div className="grid grid-cols-2 gap-10 sm:grid-cols-4">
            <FooterColumn title="Producto">
              <li><a href={`${landing}#como-funciona`}>Cómo funciona</a></li>
              <li><a href={`${landing}#para-llevar`}>Para llevar</a></li>
              <li><a href={`${landing}#panel`}>Panel</a></li>
              <li><a href={`${landing}#comparacion`}>Comparación</a></li>
              <li><a href={`${landing}#instalacion`}>Instalación</a></li>
            </FooterColumn>
            <FooterColumn title="Formas de pago">
              <li>CoDi con QR</li>
              <li>CoDi al celular</li>
              <li>Efectivo</li>
              <li>Cuenta dividida</li>
            </FooterColumn>
            <FooterColumn title="QRico">
              <li><Link href="/demo">Probar la demo</Link></li>
              <li><Link href="/proceso">Cómo lo hicimos</Link></li>
              <li><Link href="/quienes-somos">Quiénes somos</Link></li>
              <li><Link href="/login">Entrar al panel</Link></li>
            </FooterColumn>
            <FooterColumn title="Contacto">
              <li><a href="mailto:jesus@jesusvelez.xyz">Correo</a></li>
              <li><a href="https://www.linkedin.com/in/jesus-velez-soto-28ab11156/">LinkedIn</a></li>
              <li><a href="https://github.com/ChuyDev-exe">GitHub</a></li>
              <li><a href="https://jesusvelez.xyz">jesusvelez.xyz</a></li>
            </FooterColumn>
          </div>
        </div>
        <div className="mt-16 flex flex-wrap justify-between gap-x-10 gap-y-3 border-t border-stone-800 py-6 text-sm text-stone-400">
          <p>© 2026 QRico</p>
          <p>CoDi® es una marca de Banco de México. QRico no es un producto oficial de Banco de México ni de pey.</p>
        </div>
      </div>
      <p
        data-wordmark
        aria-hidden="true"
        className={`${display.className} flex select-none justify-center overflow-clip whitespace-nowrap pb-[7vw] text-[30.5vw] font-extrabold leading-[0.95] tracking-tighter text-brand-500`}
      >
        {[..."QRico"].map((letter, i) => <span key={i} data-letter className="inline-block">{letter}</span>)}
      </p>
    </footer>
  );
}

export type ScreenProps = { label: string; title: string; text: string; src: string; alt: string };

// El equipo cabe completo aunque la ventana sea baja (la captura es de 5:3).
const fit = "story:mx-auto story:w-full story:max-w-[calc((100svh-22rem)*1.6)] story:lg:max-w-[calc((100svh-15rem)*1.6)]";

/** Paso de la mesa: con scroll, todos ocupan el mismo lugar y cada captura entra sobre la anterior. */
export function Step({ label, title, text, src, alt }: ScreenProps) {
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

export function Check({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700">
        <IconCheck className="size-3.5" />
      </span>
      <span>{children}</span>
    </li>
  );
}
