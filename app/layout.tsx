import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Providers from "./providers";
import AuthenticatedWorkspaceBar from "@/components/AuthenticatedWorkspaceBar";
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "PeopleHub",
    template: "%s | PeopleHub",
  },
  description:
    "Multi-tenant workforce management for organizations, HR teams, and employees.",
  applicationName: "PeopleHub",
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
  <Providers>
  <Suspense fallback={null}>
  <AuthenticatedWorkspaceBar />
  </Suspense>
  {children}
</Providers>
</body>
    </html>
  );
}
