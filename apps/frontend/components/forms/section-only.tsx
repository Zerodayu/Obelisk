"use client";

import { useAtomValue } from "jotai";

import { ContextRequired } from "@/components/forms/context-required";
import { selectedClassSectionIdAtom } from "@/lib/store/atoms/academic";

/**
 * NOTE: section-bound panels must not render unit-wide data while the academic
 * context is empty — their atoms fetch all sections until a section is picked.
 */
export function SectionOnly({ children }: { children: React.ReactNode }) {
	const sectionId = useAtomValue(selectedClassSectionIdAtom);
	if (!sectionId) return <ContextRequired scope="class-section" />;
	return <>{children}</>;
}
