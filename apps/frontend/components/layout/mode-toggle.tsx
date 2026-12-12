"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import { useTheme } from "@/components/theme";
import { Button } from "@/components/ui/button";

/** NOTE: light/dark switch; persists via the `<Theme>` provider. */
export function ModeToggle() {
	const { resolvedDark, setColorMode } = useTheme();
	// NOTE: theme state initializes from localStorage on the client but the
	// server always renders the light default — gate until mount so the
	// first client render matches SSR (no hydration mismatch).
	const [mounted, setMounted] = useState(false);
	useEffect(() => setMounted(true), []);
	const dark = mounted && resolvedDark;
	const label = dark ? "Switch to light mode" : "Switch to dark mode";

	return (
		<Button
			variant="ghost"
			size="icon-sm"
			aria-label={label}
			title={label}
			onClick={() => setColorMode(dark ? "light" : "dark")}
		>
			{dark ? <Sun /> : <Moon />}
		</Button>
	);
}
