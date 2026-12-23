import { display, Footer, Header } from "../conoce/parts";
import { Demo } from "./demo";

export const metadata = {
  title: "Demo",
  description: "Prueba las pantallas de QRico en tu navegador: pide, divide la cuenta y paga con un QR de prueba.",
};

export default function Page() {
  return (
    <div className="bg-cream-50">
      <Header current="/demo" />
      <main className="mx-auto max-w-6xl px-5 pb-24 pt-12 sm:pt-16">
        <h1 className={`${display.className} text-4xl font-extrabold tracking-tight text-stone-900 sm:text-6xl`}>
          Prueba las pantallas
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-stone-600">
          Es el mismo programa del dispositivo, corriendo en tu navegador. Pide, divide la cuenta y paga: el QR es de
          prueba y nada se cobra. Con los botones de abajo haces lo que haría el personal.
        </p>
        <Demo />
      </main>
      <Footer current="/demo" />
    </div>
  );
}
