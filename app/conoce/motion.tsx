"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { type ReactNode, useLayoutEffect, useRef } from "react";

// Igual que la variante `story` de globals.css. Fuera de ella (movimiento reducido o celular acostado) no hay animación.
const STORY = "(prefers-reduced-motion: no-preference) and ((min-width: 64rem) or (orientation: portrait))";

/** Anima con el scroll lo que lleva `data-*` en la landing; el contenido sigue saliendo del servidor. */
export function Motion({ className, children }: { className: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia(root);
    media.add(STORY, () => {
      const all = (selector: string) => gsap.utils.toArray<HTMLElement>(selector, root.current);

      // Portada: el equipo se adelanta y el panel se queda atrás.
      gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: "[data-hero]", start: "top 25%", end: "bottom top", scrub: 0.6 } })
        .to("[data-hero-panel]", { yPercent: 16, scale: 0.94, opacity: 0.5 }, 0)
        .to("[data-hero-device]", { yPercent: -14, scale: 1.14, transformOrigin: "20% 100%" }, 0);

      // Mesa: un solo equipo fijo; cada captura sube sobre la anterior y se queda un momento quieta.
      // El redondeo del recorte es el del marco: sin él se encima la sombra en las esquinas.
      const steps = all("[data-step]");
      gsap.from(steps[0].querySelector("[data-shot]"), {
        rotateX: 38, scale: 0.8, transformPerspective: 1200, transformOrigin: "50% 100%", ease: "none",
        scrollTrigger: { trigger: "[data-story]", start: "top 75%", end: "top top", scrub: 0.6 },
      });
      const story = gsap.timeline({
        defaults: { duration: 0.5, ease: "power2.inOut" },
        scrollTrigger: { trigger: "[data-story]", start: "top top", end: "bottom bottom", scrub: 0.6 },
      });
      steps.slice(1).forEach((step, i) => {
        const at = i + 0.5;
        story
          .to(steps[i].querySelector("[data-copy]"), { opacity: 0, y: -40, duration: 0.25, ease: "power2.in" }, at)
          .fromTo(step.querySelector("[data-shot]"), { clipPath: "inset(100% 0% 0% 0% round 22px)" }, { clipPath: "inset(0% 0% 0% 0% round 22px)" }, at)
          .from(step.querySelector("img"), { yPercent: 30 }, at)
          .fromTo(step.querySelector("[data-copy]"), { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.25, ease: "power2.out" }, at + 0.25);
      });
      story.to({}, { duration: 0.5 });
      story.fromTo("[data-progress]", { scaleX: 0 }, { scaleX: 1, duration: story.duration(), ease: "none" }, 0);

      // Para llevar: las pantallas pasan de lado.
      const track = root.current!.querySelector<HTMLElement>("[data-track]")!;
      const pan = gsap.to(track, {
        x: () => document.documentElement.clientWidth - track.scrollWidth, ease: "none",
        scrollTrigger: { trigger: "[data-pan]", start: "top top", end: "bottom bottom", scrub: 0.6, invalidateOnRefresh: true },
      });
      for (const slide of all("[data-slide]"))
        gsap.from(slide.querySelector("[data-shot]"), {
          rotateY: -28, scale: 0.86, transformPerspective: 1200, ease: "none",
          scrollTrigger: { trigger: slide, containerAnimation: pan, start: "left 100%", end: "left 45%", scrub: true },
        });
      gsap.from("[data-phone]", {
        yPercent: 70, rotate: 14, ease: "none",
        scrollTrigger: { trigger: "[data-phone]", containerAnimation: pan, start: "left 110%", end: "left 82%", scrub: true },
      });

      // Panel e instalación: las imágenes se levantan al llegar; lo demás aparece escalonado.
      for (const image of all("[data-tilt]"))
        gsap.from(image, {
          rotateX: 32, scale: 0.88, opacity: 0.4, transformPerspective: 1400, transformOrigin: "50% 100%", ease: "none",
          scrollTrigger: { trigger: image, start: "top 100%", end: "top 35%", scrub: 0.6 },
        });
      gsap.set("[data-reveal]", { opacity: 0, y: 48 });
      ScrollTrigger.batch("[data-reveal]", {
        start: "top 88%", once: true,
        onEnter: (items) => gsap.to(items, { opacity: 1, y: 0, duration: 0.7, stagger: 0.1, ease: "power3.out" }),
      });
    });
    return () => media.revert();
  }, []);

  return <div ref={root} className={className}>{children}</div>;
}
