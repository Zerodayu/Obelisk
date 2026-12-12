"use client";

/**
 * Inline anchor shown by a form whose academic context is not set yet — the
 * per-form Program/Term/Class-section selectors were removed in favor of the
 * shared workflow picker (`AcademicContextPicker`, via `KioskShell`), so an
 * empty context disables the form here instead of offering a local dropdown.
 */
export function ContextRequired({
	scope,
	className,
}: {
	scope: "program" | "program-term" | "class-section" | "term";
	className?: string;
}) {
	const message =
		scope === "class-section"
			? "Select a class section in the Course Attainment workflow first."
			: scope === "program-term"
				? "Select a program and term in the workflow Academic Context card first."
				: scope === "term"
					? "Select an academic term in the workflow Academic Context card first."
					: "Select a program in the workflow Academic Context card first.";

	return (
		<div
			className={`border-border bg-muted/40 text-muted-foreground rounded-2xl border p-4 text-sm ${className ?? ""}`}
		>
			{message}
		</div>
	);
}
