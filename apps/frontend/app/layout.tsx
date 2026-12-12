import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import Script from "next/script";

import "./globals.css";

import { Theme } from "@/components/theme";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { UmamiConsentDrawer } from "@/components/umami/umami-consent";
import { StoreProvider } from "@/lib/store";
import { THEME_STORAGE_KEY } from "@/lib/theme-constants";
import { cn } from "@/lib/utils";
import { app } from "@/utils/app-info";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

const geistSans = Geist({
	variable: "--font-geist-sans",
	subsets: ["latin"],
});

const geistMono = Geist_Mono({
	variable: "--font-geist-mono",
	subsets: ["latin"],
});

const THEME_INIT_SCRIPT = `(function () {
  try {
    var stored = null;
    try {
      var ms = JSON.parse(localStorage.getItem("${THEME_STORAGE_KEY}"));
      if (ms && (ms.colorMode === "light" || ms.colorMode === "dark" || ms.colorMode === "system")) {
        stored = ms.colorMode;
      }
    } catch (e) {}
    if (!stored) {
      try {
        var legacy = localStorage.getItem("theme");
        if (legacy === "light" || legacy === "dark" || legacy === "system") {
          stored = legacy;
        }
      } catch (e) {}
    }
    if (!stored) {
      stored = "light";
    }
    var root = document.documentElement;
    var resolved =
      stored === "system"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light"
        : stored;
    root.classList.remove("light", "dark");
    root.classList.add(resolved);
    root.style.colorScheme = resolved;
  } catch (e) {}
})();`;

export const metadata: Metadata = {
	title: app.legalTitle,
	description: app.description,
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html
			lang="en"
			suppressHydrationWarning
			className={cn(
				"h-full",
				"antialiased",
				geistSans.variable,
				geistMono.variable,
				"font-sans",
				inter.variable,
			)}
		>
			<Theme colorMode="light" storageKey={THEME_STORAGE_KEY}>
				<StoreProvider>
					<TooltipProvider>
						<body className="flex min-h-full flex-col">
							{/* NOTE: next/script inside body (not a raw tag, not a direct
							    child of html) — beforeInteractive hoists execution to
							    before hydration without React script-tag errors. */}
							<Script
								id="theme-init"
								strategy="beforeInteractive"
								dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
							/>
							<UmamiConsentDrawer />
							<Toaster />
							{children}
						</body>
					</TooltipProvider>
				</StoreProvider>
			</Theme>
		</html>
	);
}
