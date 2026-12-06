"use client";

import { useAtomValue, useSetAtom } from "jotai";
import { useEffect } from "react";

import {
	selectedClassSectionIdAtom,
	setClassSectionContextAtom,
} from "@/lib/store/atoms/academic";

/**
 * Clears a persisted class-section context when the screen offers no section
 * picker — otherwise dashboard charts silently scope to a section left behind
 * by another session on the same browser (the id is localStorage-backed).
 */
export function SectionContextReset({ enabled }: { enabled: boolean }) {
	const classSectionId = useAtomValue(selectedClassSectionIdAtom);
	const setSectionContext = useSetAtom(setClassSectionContextAtom);

	useEffect(() => {
		if (enabled && classSectionId) setSectionContext(null);
	}, [enabled, classSectionId, setSectionContext]);

	return null;
}
