import { ToastProvider } from "@/components/shared/toast-provider";
import type { Metadata } from "next";
import "@/styles/globals.css";
export const metadata: Metadata = {
  title: "DossierHub",
  description: "Academic records and dossier preparation",
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
