import type { Metadata, Viewport } from "next";
import { Heebo } from "next/font/google";
import { Suspense } from "react";
import { DirectionProvider } from "@/components/ui/direction";
import { AppShell } from "@/components/shell/app-shell";
import { PageSkeleton } from "@/components/shell/page-skeleton";
import { ProgressProvider } from "@/components/progress/progress-provider";
import { RegisterServiceWorker } from "@/components/pwa/register-sw";
import "./globals.css";

const heebo = Heebo({
  subsets: ["hebrew", "latin"],
  variable: "--font-sans",
  display: "swap",
});

const themeBoot = `
try {
  var stored = localStorage.getItem("pinkas-theme");
  var dark = stored === "dark" || (stored !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
} catch (e) {}
`;

export const metadata: Metadata = {
  title: {
    default: "פנקס — לימוד לסוכן ביטוח",
    template: "%s · פנקס",
  },
  description:
    "מחברת לימוד בעברית למסלול סוכן ביטוח רב-תחומי. סיכומים, כרטיסיות ותרגול לקורס כלכלה.",
  applicationName: "פנקס",
  manifest: "./manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "פנקס",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "./icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "./icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "./icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0e6b60" },
    { media: "(prefers-color-scheme: dark)", color: "#16312e" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl" className={`${heebo.variable} h-full`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
      </head>
      <body className="min-h-dvh">
        <DirectionProvider direction="rtl">
          <ProgressProvider>
            <Suspense
              fallback={
                <div className="mx-auto max-w-lg px-4 py-8">
                  <PageSkeleton />
                </div>
              }
            >
              <AppShell>{children}</AppShell>
            </Suspense>
            <RegisterServiceWorker />
          </ProgressProvider>
        </DirectionProvider>
      </body>
    </html>
  );
}
