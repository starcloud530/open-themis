import type { Metadata } from "next";
import "./globals.css";
import { GroupProvider } from "@/lib/group-context";
import { I18nProvider } from "@/lib/i18n-provider";
import { ConsoleModeProvider } from "@/lib/console-mode";
import { ThemeProvider } from "@/lib/theme";
import { AppShell } from "@/components/layout/app-shell";
import { ToastProvider } from "@/components/ui/toast";

export const metadata: Metadata = {
  title: "Themis Console",
  description: "Themis AI customer service operations console",
  icons: {
    icon: [
      { url: "/brand/logo-mark.svg", type: "image/svg+xml" },
      { url: "/brand/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: "/brand/icon-512.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <I18nProvider>
            <ConsoleModeProvider>
              <GroupProvider>
                <ToastProvider>
                  <AppShell>{children}</AppShell>
                </ToastProvider>
              </GroupProvider>
            </ConsoleModeProvider>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
