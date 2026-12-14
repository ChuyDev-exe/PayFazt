import type { Metadata } from "next";

import { Toaster } from "@/app/components/ui";

import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Codi POS", template: "%s · Codi POS" },
  description: "Punto de venta para restaurantes",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="antialiased">
      <body className="min-h-dvh text-stone-800 print:bg-white">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
