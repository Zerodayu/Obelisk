"use client";

import {
	type ComponentPropsWithoutRef,
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";

import { THEME_STORAGE_KEY } from "@/lib/theme-constants";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

type ColorMode = "light" | "dark" | "system";

interface ThemeContextValue {
	colorMode: ColorMode;
	resolvedDark: boolean;
	hydrated: boolean;
	setColorMode: (mode: ColorMode) => void;
	cycleColorMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

// ---------------------------------------------------------------------------
// useTheme
// ---------------------------------------------------------------------------

function useTheme(): ThemeContextValue {
	const ctx = useContext(ThemeContext);
	if (!ctx) {
		throw new Error("useTheme must be used within a <Theme> provider");
	}
	return ctx;
}

// ---------------------------------------------------------------------------
// Color mode
// ---------------------------------------------------------------------------

function isColorMode(value: unknown): value is ColorMode {
	return value === "light" || value === "dark" || value === "system";
}

function resolveColorMode(mode: ColorMode): boolean {
	if (mode === "system") {
		return typeof window !== "undefined"
			? window.matchMedia("(prefers-color-scheme: dark)").matches
			: false;
	}
	return mode === "dark";
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

interface StoredSettings {
	colorMode: ColorMode;
}

function loadSettings(
	key: string | null,
	defaults: StoredSettings,
): StoredSettings {
	if (!key || typeof window === "undefined") return defaults;
	try {
		const raw = localStorage.getItem(key);
		if (raw) {
			const parsed = JSON.parse(raw);
			return {
				colorMode: isColorMode(parsed.colorMode)
					? parsed.colorMode
					: defaults.colorMode,
			};
		}
	} catch {}
	// NOTE: legacy `theme` key (light/dark/system)
	try {
		if (typeof window !== "undefined") {
			const legacy = window.localStorage.getItem("theme");
			if (isColorMode(legacy)) return { colorMode: legacy };
		}
	} catch {}
	return defaults;
}

function saveSettings(key: string | null, settings: StoredSettings) {
	if (!key || typeof window === "undefined") return;
	try {
		localStorage.setItem(key, JSON.stringify(settings));
	} catch {}
}

// ---------------------------------------------------------------------------
// <Theme> component
// ---------------------------------------------------------------------------

interface ThemeRootProps {
	colorMode?: ColorMode;
	storageKey?: string | null;
	children: ReactNode;
}

type ThemeScopedProps = ComponentPropsWithoutRef<"div"> & {
	dark?: boolean;
	children: ReactNode;
};

type ThemeProps = ThemeRootProps | ThemeScopedProps;

function Theme(props: ThemeProps) {
	const parent = useContext(ThemeContext);
	if (parent) {
		return <ScopedTheme {...(props as ThemeScopedProps)} />;
	}
	return <RootTheme {...(props as ThemeRootProps)} />;
}

// ---------------------------------------------------------------------------
// Root theme (outermost <Theme>)
// ---------------------------------------------------------------------------

function RootTheme({
	colorMode: colorModeProp = "system",
	storageKey = THEME_STORAGE_KEY,
	children,
}: ThemeRootProps) {
	const defaults: StoredSettings = { colorMode: colorModeProp };

	// NOTE: initialize synchronously from localStorage on the client so the first
	// paint matches the persisted theme (no flash); SSR starts from defaults.
	const [settings, setSettings] = useState<StoredSettings>(() =>
		loadSettings(storageKey, defaults),
	);
	const [hydrated] = useState(true);
	const [resolvedDark, setResolvedDark] = useState(() =>
		resolveColorMode(settings.colorMode),
	);

	// NOTE: CSS tokens live in globals.css `:root` / `.dark`; only flip the class
	useEffect(() => {
		const root = document.documentElement;
		root.classList.toggle("dark", resolvedDark);
		root.classList.toggle("light", !resolvedDark);
		root.style.colorScheme = resolvedDark ? "dark" : "light";
	}, [resolvedDark]);

	useEffect(() => {
		setResolvedDark(resolveColorMode(settings.colorMode));

		if (settings.colorMode === "system") {
			const mq = window.matchMedia("(prefers-color-scheme: dark)");
			const handler = () => setResolvedDark(mq.matches);
			mq.addEventListener("change", handler);
			return () => mq.removeEventListener("change", handler);
		}
	}, [settings.colorMode]);

	useEffect(() => {
		saveSettings(storageKey, settings);
	}, [settings, storageKey]);

	const setColorMode = useCallback(
		(mode: ColorMode) => setSettings((prev) => ({ ...prev, colorMode: mode })),
		[],
	);

	const cycleColorMode = useCallback(
		() =>
			setSettings((prev) => ({
				...prev,
				colorMode:
					prev.colorMode === "system"
						? "light"
						: prev.colorMode === "light"
							? "dark"
							: "system",
			})),
		[],
	);

	const value = useMemo<ThemeContextValue>(
		() => ({
			colorMode: settings.colorMode,
			resolvedDark,
			hydrated,
			setColorMode,
			cycleColorMode,
		}),
		[settings.colorMode, resolvedDark, hydrated, setColorMode, cycleColorMode],
	);

	return (
		<ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
	);
}

// ---------------------------------------------------------------------------
// Scoped theme (nested <Theme>) — re-applies tokens via the `.dark` class
// ---------------------------------------------------------------------------

function ScopedTheme({
	dark: darkOverride,
	className,
	children,
	...divProps
}: ThemeScopedProps) {
	const parent = useTheme();
	const dark = darkOverride ?? parent.resolvedDark;

	return (
		<div {...divProps} className={cn(dark && "dark", className)}>
			{children}
		</div>
	);
}

export type {
	ColorMode,
	ThemeContextValue,
	ThemeProps,
	ThemeRootProps,
	ThemeScopedProps,
};
export { Theme, ThemeContext, useTheme };
