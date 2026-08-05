import type { Metadata } from "next";
import "./globals.css";
import { GroupProvider } from "@/lib/group-context";
import { ThemeProvider } from "@/lib/theme";
import { AppShell } from "@/components/layout/app-shell";
import { ToastProvider } from "@/components/ui/toast";

export const metadata: Metadata = {
  title: "Themis 管理台",
  description: "AI 客服系统 Themis 运营管理后台",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <GroupProvider>
            <ToastProvider>
              <AppShell>{children}</AppShell>
            </ToastProvider>
          </GroupProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
