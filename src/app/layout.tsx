import type { Metadata, Viewport } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import { appConfig } from "@/config/app";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: appConfig.name, template: `%s · ${appConfig.name}` },
  description: appConfig.description,
  applicationName: appConfig.name,
  appleWebApp: { capable: true, title: appConfig.shortName, statusBarStyle: "default" },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: appConfig.themeColor,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={appConfig.locale} className="h-full antialiased">
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
