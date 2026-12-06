"use client";

import { Moon, Sun } from "lucide-react";

import { useTheme } from "@/components/theme";
import { Button } from "@/components/ui/button";

/** NOTE: light/dark switch; persists via the `<Theme>` provider. */
export function ModeToggle() {
	const { resolvedDark, setColorMode } = useTheme();
	const label = resolvedDark ? "Switch to light mode" : "Switch to dark mode";

	return (
		<Button
			variant="ghost"
			size="icon-sm"
			aria-label={label}
			title={label}
			onClick={() => setColorMode(resolvedDark ? "light" : "dark")}
		>
			{resolvedDark ? <Sun /> : <Moon />}
		</Button>
	);
}
