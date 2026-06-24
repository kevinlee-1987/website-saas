import type { Metadata } from "next";
import {
  Plus_Jakarta_Sans,
  Inter,
  Sora,
  Poppins,
  Playfair_Display,
  Lora,
  Archivo,
} from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { colorModeNoFlashScript } from "@/lib/theme/ColorModeProvider";

// The 7 theme-console fonts (FontId enum). Each exposes a CSS variable consumed
// by lib/theme/tokens.ts FONT_STACK (--site-font-head/body) and globals.css.
// Loaded at the ROOT so both /site (front-end) AND the /admin theme-console live
// preview resolve the real webfonts. display:'swap' + latin subset bound cost.
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["500", "600", "700", "800"], variable: "--font-jakarta", display: "swap" });
const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-inter", display: "swap" });
const sora = Sora({ subsets: ["latin"], weight: ["400", "600", "700", "800"], variable: "--font-sora", display: "swap" });
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-poppins", display: "swap" });
const playfair = Playfair_Display({ subsets: ["latin"], weight: ["500", "600", "700", "800"], variable: "--font-playfair", display: "swap" });
const lora = Lora({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-lora", display: "swap" });
const archivo = Archivo({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-archivo", display: "swap" });

const fontVars = [
  jakarta.variable,
  inter.variable,
  sora.variable,
  poppins.variable,
  playfair.variable,
  lora.variable,
  archivo.variable,
].join(" ");

export const metadata: Metadata = {
  title: "Site Builder Studio",
  description: "多租户建站 SAAS — 租户后台",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh" className={`dark ${fontVars}`} suppressHydrationWarning>
      <head>
        {/* Set color mode before paint to avoid the light->dark flash. */}
        <script dangerouslySetInnerHTML={{ __html: colorModeNoFlashScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
