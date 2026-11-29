import type { Metadata } from "next";
import localFont from "next/font/local";
import { AppProviders } from "@/components/providers/AppProviders";
import "./globals.css";

const bartle = localFont({
  src: "../fonts/bbh-bartle/BBHBartle-Regular.ttf",
  display: "swap",
  weight: "400",
  variable: "--font-bartle",
});

export const metadata: Metadata = {
  title: {
    default: "INSTA PREVIEW",
    template: "%s · INSTA PREVIEW",
  },
  description: "Preview how new posts and Reels will look on your Instagram profile before you publish.",
  applicationName: "INSTA PREVIEW",
  icons: {
    icon: [{ url: "/icon", type: "image/png" }],
    apple: [{ url: "/apple-icon", type: "image/png" }],
  },
};

const themeBootstrap =
  '(function(){try{var t=localStorage.getItem("caka.admin.theme");document.documentElement.setAttribute("data-theme",t==="dark"?"dark":"light")}catch(e){document.documentElement.setAttribute("data-theme","light")}try{var m=window.matchMedia("(max-width:768px)");document.documentElement.setAttribute("data-compact",m.matches?"true":"false")}catch(e){document.documentElement.setAttribute("data-compact","false")}})()';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={bartle.variable} data-theme="light" data-compact="false" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
