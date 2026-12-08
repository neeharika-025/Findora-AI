import type { Metadata } from "next";
import { AuthProvider } from "@/lib/auth/demoAuth";
import { Navbar } from "@/components/Navbar";
import { FindoraChatbot } from "@/components/FindoraChatbot";
import "./globals.css";

export const metadata: Metadata = {
  title: "Findora AI — Campus Lost & Found Detective",
  description:
    "AI-powered campus Lost & Found powered by Google Gemini multi-agent orchestration and Cloud Firestore.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <Navbar />
          <main className="container">{children}</main>
          <FindoraChatbot />
        </AuthProvider>
      </body>
    </html>
  );
}
