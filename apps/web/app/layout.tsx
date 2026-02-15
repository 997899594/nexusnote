import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "@/features/shared/components/layout/ThemeProvider";
import { PWAProvider } from "@/features/shared/components/pwa/PWAProvider";
import { Toaster } from "@/features/shared/components/ui/Toast";
import { KeyboardShortcutsProvider } from "@/features/shared/components/KeyboardShortcuts";
import { CommandPalette } from "@/features/shared/components/CommandPalette";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "NexusNote - AI 驱动的第二大脑",
  description: "智能学习与知识管理平台",
  manifest: "/manifest.json",
  themeColor: "#000000",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "NexusNote",
  },
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
  viewport: {
    width: "device-width",
    initialScale: 1,
    maximumScale: 5,
    userScalable: true,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className={inter.className}>
        <PWAProvider>
          <SessionProvider>
            <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
              <KeyboardShortcutsProvider>
                <div className="min-h-screen bg-background text-foreground">
                  {children}
                </div>
                <CommandPalette />
                <Toaster />
              </KeyboardShortcutsProvider>
            </ThemeProvider>
          </SessionProvider>
        </PWAProvider>
      </body>
    </html>
  );
}
