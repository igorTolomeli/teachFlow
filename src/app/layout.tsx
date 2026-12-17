import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";

import { Toaster } from "@/components/ui/sonner";

import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "TeachFlow", template: "%s · TeachFlow" },
  description: "Menos trabalho organizando aulas, mais tempo ensinando.",
  applicationName: "TeachFlow",
};

export const viewport: Viewport = {
  themeColor: "#142235",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={manrope.variable}>
      <body className="min-h-dvh">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
