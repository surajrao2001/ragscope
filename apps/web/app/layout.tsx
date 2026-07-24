import type { Metadata, Viewport } from "next";
import { ibmPlexSans, jetbrainsMono } from "@/lib/fonts";
import { ThemeProvider } from "@/components/ui/ThemeProvider";
import { QueryProvider } from "@/lib/providers/QueryProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "RAGScope — RAG Pipeline Observatory",
    template: "%s · RAGScope",
  },
  description:
    "RAGScope makes Retrieval-Augmented Generation pipelines observable: chunking, retrieval, context assembly, and generation visualized live instead of hidden behind a spinner.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0a0d12",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" className={`${ibmPlexSans.variable} ${jetbrainsMono.variable}`}>
      <body className="font-sans antialiased">
        <ThemeProvider defaultTheme="dark">
          <QueryProvider>{children}</QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
