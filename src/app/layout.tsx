import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { KoslyProvider } from "@/context/KoslyContext";
import { AppShell } from "@/components/AppShell";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Kosly — Kelola kos tanpa buku catatan",
  description:
    "Tagihan kos tercatat otomatis, yang telat langsung ketahuan. Kelola penghuni dan penagihan WhatsApp dalam satu tempat.",
  icons: {
    icon: "/brand/favicon.svg",
  },
};

const themeInitScript = `
(function () {
  try {
    var saved = localStorage.getItem('kosly_theme');
    if (saved === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} h-full antialiased`}
    >
      <head>
        <Script
          id="theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: themeInitScript }}
        />
      </head>
      <body className="min-h-full">
        <KoslyProvider>
          <AppShell>{children}</AppShell>
        </KoslyProvider>
      </body>
    </html>
  );
}
