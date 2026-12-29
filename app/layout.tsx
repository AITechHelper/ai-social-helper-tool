import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";
import ScrollToTopOnRouteChange from "./_components/ScrollToTopOnRouteChange";
import Footer from "./_components/Footer";
import { ToastProvider } from "./_components/ToastProvider";
import NotificationsProvider from "./_components/NotificationsProvider";
import UpgradeButton from "./_components/UpgradeButton";
import TabBar from "./_components/TabBar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AI Social Media Helper",
  description: "AI-powered social media content tailored to your niche.",
  icons: {
    icon: "/logo-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider>
      <html lang="en">
        <head>
          <meta name="viewport" content="width=device-width, initial-scale=1" />
        </head>
        <body
          className={`${geistSans.variable} ${geistMono.variable} antialiased`}
        >
          <ToastProvider>
            <NotificationsProvider />
            <ScrollToTopOnRouteChange />
            <UpgradeButton />
            {children}
            <Footer />
            <TabBar />
          </ToastProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}
