import type { Metadata } from "next";
import "@fontsource-variable/plus-jakarta-sans/wght.css";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/sora/wght.css";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-500.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/poppins/latin-700.css";
import "@fontsource-variable/playfair-display/wght.css";
import "@fontsource-variable/lora/wght.css";
import "@fontsource-variable/archivo/wght.css";
import "./globals.css";
import { Providers } from "./providers";
import { colorModeNoFlashScript } from "@/lib/theme/ColorModeProvider";

export const metadata: Metadata = {
  title: "Site Builder Studio",
  description: "多租户建站 SAAS — 租户后台",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh" className="dark" suppressHydrationWarning>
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
