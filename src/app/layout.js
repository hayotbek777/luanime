import Script from "next/script";
import Link from "next/link";
import "./globals.css";
import AuthProvider from "@/components/AuthProvider";
import BottomNav from "@/components/BottomNav";
import HeaderUser from "@/components/HeaderUser";

export const metadata = {
  title: "LUA ANIME — Anime filmlar va seriallar",
  description:
    "LUA ANIME — o'zbek tilidagi anime filmlar va seriallar. Mutlaqo bepul tomosha qiling.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f1115",
};

export default function RootLayout({ children }) {
  return (
    <html lang="uz">
      <body>
        <Script
          src="https://telegram.org/js/telegram-web-app.js"
          strategy="beforeInteractive"
        />
        <AuthProvider>
          <header className="topbar">
            <div className="topbar__inner">
              <Link href="/" className="logo" aria-label="LUA ANIME — bosh sahifa">
                LUA<span>ANIME</span>
              </Link>
              <nav className="topbar__nav" aria-label="Yuqori navigatsiya">
                <Link href="/">Bosh sahifa</Link>
                <Link href="/favorites">Sevimlilar</Link>
                <Link href="/history">Tarix</Link>
                <Link href="/profile">Profil</Link>
              </nav>
              <HeaderUser />
            </div>
          </header>
          <main className="container">{children}</main>
          <BottomNav />
        </AuthProvider>
      </body>
    </html>
  );
}
