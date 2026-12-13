// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { describe, expect, it } from "bun:test";

import { createStore } from "jotai";

// NOTE: fake sessionStorage + window before importing the atom module, so its
// storage binding resolves to the fake (a fresh store then simulates a refresh).
const backing = new Map<string, string>();
const fakeSessionStorage = {
	getItem: (key: string) => backing.get(key) ?? null,
	setItem: (key: string, value: string) => {
		backing.set(key, value);
	},
	removeItem: (key: string) => {
		backing.delete(key);
	},
};
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = {
	sessionStorage: fakeSessionStorage,
	addEventListener: () => {},
	removeEventListener: () => {},
};
globals.sessionStorage = fakeSessionStorage;

const { scopedNarrativeCacheAtom, scopedSectionNarrativeKey } =
	await import("@/lib/store/atoms/scoped-narrative");

const ENTRY = {
	includeInPdf: true,
	result: {
		status: "ok" as const,
		scopeLevel: "section" as const,
		scopeLabel: "BSIT — IT 101 — Section 1A",
		error: null,
		reason: null,
		narrative: {
			generatedAt: "2026-12-13T00:00:00.000Z",
			humanReviewRequired: true as const,
			summary: "CLO1 needs stronger lab alignment.",
			recommendations: [],
			pattern: null,
			factors: [],
			dataLimitations: [],
			missingSections: [],
			provenance: null,
		},
	},
};

describe("scopedNarrativeCacheAtom persistence", () => {
	it("survives a remount via sessionStorage (refresh keeps the insight)", () => {
		const key = scopedSectionNarrativeKey("sec-1");

		const first = createStore();
		const unsubFirst = first.sub(scopedNarrativeCacheAtom, () => {});
		first.set(scopedNarrativeCacheAtom, (prev) => ({
			...prev,
			[key]: ENTRY,
		}));
		unsubFirst();

		expect(backing.get("obelisk.scopedNarrative")).toContain("CLO1");

		const refreshed = createStore();
		const unsubRefreshed = refreshed.sub(scopedNarrativeCacheAtom, () => {});
		const restored = refreshed.get(scopedNarrativeCacheAtom);
		unsubRefreshed();

		expect(restored[key]?.includeInPdf).toBe(true);
		expect(restored[key]?.result.narrative?.summary).toContain("CLO1");

		delete globals.window;
		delete globals.sessionStorage;
	});
});
