import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pit Wall Memory — Strategy Layer",
  description: "F1 race-strategy memory layer built on Cognee's hybrid graph-vector store.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
