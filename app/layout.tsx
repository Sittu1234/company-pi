import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import { ThemeBoot } from "@/components/theme-boot";
import { NavigationProgress } from "@/components/layout/navigation-progress";
import "./globals.css";

const font = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
});

export const metadata: Metadata = {
  title: "SPARS ERP – Kalpana Traders Company Management",
  description: "Enterprise company management for Kalpana Traders: CRM, inventory, purchase, payroll, dealer portal and more.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${font.variable} font-sans`}>
        <ThemeBoot />
        <NavigationProgress />
        {children}
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}
