"use client";

import { ColorModeProvider } from "@/lib/theme/ColorModeProvider";
import { AuthProvider } from "@/lib/auth/AuthProvider";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ColorModeProvider>
      <AuthProvider>{children}</AuthProvider>
    </ColorModeProvider>
  );
}
