import type { Metadata } from "next";
import "./globals.css";
import { GroupProvider } from "@/lib/group-context";
import { I18nProvider } from "@/lib/i18n-provider";
import { ThemeProvider } from "@/lib/theme";
import { AppShell } from "@/components/layout/app-shell";
import { ToastProvider } from "@/components/ui/toast";

export const metadata: Metadata = {
  title: "Themis Console",
  description: "Themis AI customer service operations console",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <I18nProvider>
            <GroupProvider>
              <ToastProvider>
                <AppShell>{children}</AppShell>
              </ToastProvider>
            </GroupProvider>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
