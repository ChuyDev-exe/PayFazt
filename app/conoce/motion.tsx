"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { type ReactNode, useLayoutEffect, useRef } from "react";

// Igual que la variante `story` de globals.css. Fuera de ella (movimiento reducido o celular acostado) no hay animación.
const STORY = "(prefers-reduced-motion: no-preference) and ((min-width: 64rem) or (orientation: portrait))";

/** Anima con el scroll lo que lleva `data-*` en la landing, /proceso y /quienes-somos; el contenido sigue saliendo del servidor. */
export function Motion({ className, children }: { className: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia(root);
    media.add(STORY, () => {
      const all = (selector: string) => gsap.utils.toArray<HTMLElement>(selector, root.current);

      // Portada: el equipo se adelanta y el panel se queda atrás.
      if (all("[data-hero]").length) {
        gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: { trigger: "[data-hero]", start: "top 25%", end: "bottom top", scrub: 0.6 } })
          .to("[data-hero-panel]", { yPercent: 16, scale: 0.94, opacity: 0.5 }, 0)
          .to("[data-hero-device]", { yPercent: -14, scale: 1.14, transformOrigin: "20% 100%" }, 0);
      }

      const steps = all("[data-step]");
      // Mesa: un solo equipo fijo; cada captura sube sobre la anterior y se queda un momento quieta.
      // El redondeo del recorte es el del marco: sin él se encima la sombra en las esquinas.
      if (steps.length) {
        gsap.from(steps[0].querySelector("[data-shot]"), {
          rotateX: 38, scale: 0.8, transformPerspective: 1200, transformOrigin: "50% 100%", ease: "none",
          scrollTrigger: { trigger: "[data-story]", start: "top 75%", end: "top top", scrub: 0.6 },
        });
        const story = gsap.timeline({
          defaults: { duration: 0.5, ease: "power2.inOut" },
          scrollTrigger: { trigger: "[data-story]", start: "top top", end: "bottom bottom", scrub: 0.6 },
        });
        const words = all("[data-story-word]");
        steps.slice(1).forEach((step, i) => {
          const at = i + 0.5;
          if (words[i + 1])
            story
              .to(words[i], { opacity: 0, yPercent: -25 }, at)
              .fromTo(words[i + 1], { opacity: 0, yPercent: 25 }, { opacity: 1, yPercent: 0 }, at);
          story
            .to(steps[i].querySelector("[data-copy]"), { opacity: 0, y: -40, duration: 0.25, ease: "power2.in" }, at)
            .fromTo(step.querySelector("[data-shot]"), { clipPath: "inset(100% 0% 0% 0% round 22px)" }, { clipPath: "inset(0% 0% 0% 0% round 22px)" }, at)
            .from(step.querySelector("img"), { yPercent: 30 }, at)
            .fromTo(step.querySelector("[data-copy]"), { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.25, ease: "power2.out" }, at + 0.25);
        });
        story.to({}, { duration: 0.5 });
        story.fromTo("[data-progress]", { scaleX: 0 }, { scaleX: 1, duration: story.duration(), ease: "none" }, 0);
      }

      const track = root.current!.querySelector<HTMLElement>("[data-track]");
      // Para llevar: las pantallas pasan de lado.
      if (track) {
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
      }

      // Fondo: cada sección le presta su color a la página, que se funde al siguiente al cruzar la mitad de la pantalla, antes de que se vea su texto.
      const areas = all(":scope > main > section, :scope > footer");
      const base = getComputedStyle(root.current!).backgroundColor;
      const colors = areas.map((area) => {
        const color = getComputedStyle(area).backgroundColor;
        return color === "rgba(0, 0, 0, 0)" ? base : color;
      });
      gsap.set(areas, { backgroundColor: "transparent" });
      // El fundido lo hace CSS: GSAP no mezcla los colores lab() que entrega Tailwind 4.
      gsap.set(root.current, { transition: "background-color 700ms cubic-bezier(0.16, 1, 0.3, 1)" });
      areas.forEach((area, i) =>
        ScrollTrigger.create({
          trigger: area, start: "top 55%", end: "bottom 55%",
          onToggle: ({ isActive }) => isActive && gsap.set(root.current, { backgroundColor: colors[i] }),
        }),
      );

      // Palabras enormes de fondo: cruzan su sección mientras se ve.
      for (const word of all("[data-big]"))
        gsap.fromTo(word, { x: "12vw" }, {
          x: "-22vw", ease: "none",
          scrollTrigger: { trigger: word.closest("section"), start: "top bottom", end: "bottom top", scrub: 0.6 },
        });

      for (const phrase of all("[data-fill]"))
        gsap.fromTo(phrase.children, { opacity: 0.2 }, {
          opacity: 1, stagger: 0.2, ease: "none",
          scrollTrigger: { trigger: phrase, start: "top 80%", end: "bottom 50%", scrub: 0.6 },
        });

      // Comparación: de los $500, cada cifra baja hasta lo que llega.
      const amounts = all("[data-count]").map((element) => ({ element, text: element.textContent }));
      for (const { element, text } of amounts) {
        const amount = { value: 500 };
        gsap.to(amount, {
          value: Number(text.slice(1)), duration: 1.6, ease: "power2.inOut",
          onUpdate: () => { element.textContent = `$${amount.value.toFixed(2)}`; },
          scrollTrigger: { trigger: element, start: "top 80%", once: true },
        });
      }

      gsap.from("[data-letter]", {
        yPercent: 105, stagger: 0.08, ease: "power2.out",
        scrollTrigger: { trigger: "[data-wordmark]", start: "top bottom", end: "bottom bottom", scrub: 0.6 },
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
      return () => amounts.forEach(({ element, text }) => { element.textContent = text; });
    });
    // Tarjetas con `data-hover`: se inclinan hacia el mouse. Solo con mouse; en pantallas táctiles no hay a dónde apuntar.
    media.add("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
      const removers = gsap.utils.toArray<HTMLElement>("[data-hover]", root.current).map((card) => {
        gsap.set(card, { transformPerspective: 900 });
        const tilt = { duration: 0.5, ease: "power3.out" };
        const rotateX = gsap.quickTo(card, "rotationX", tilt);
        const rotateY = gsap.quickTo(card, "rotationY", tilt);
        const move = (event: PointerEvent) => {
          const box = card.getBoundingClientRect();
          rotateY(((event.clientX - box.left) / box.width - 0.5) * 12);
          rotateX(-((event.clientY - box.top) / box.height - 0.5) * 12);
        };
        const enter = () =>
          gsap.to(card, { scale: 1.03, boxShadow: "0 40px 60px -32px rgb(28 25 23 / 0.45)", duration: 0.4, ease: "power3.out" });
        const leave = () => {
          rotateX(0);
          rotateY(0);
          gsap.to(card, { scale: 1, boxShadow: "0 0 0 0 rgb(28 25 23 / 0)", duration: 0.6, ease: "power3.out" });
        };
        card.addEventListener("pointerenter", enter);
        card.addEventListener("pointermove", move);
        card.addEventListener("pointerleave", leave);
        return () => {
          card.removeEventListener("pointerenter", enter);
          card.removeEventListener("pointermove", move);
          card.removeEventListener("pointerleave", leave);
        };
      });
      return () => removers.forEach((remove) => remove());
    });
    return () => media.revert();
  }, []);

  return <div ref={root} className={className}>{children}</div>;
}
