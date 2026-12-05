/**
 * The program-identification block the manual puts at the head of every form.
 * All values are derived from the submission row (program, term, submitter,
 * filing date) — never typed, so they cannot drift from the record.
 */
export function FormIdentity({
	program,
	term,
	section,
	chair,
	preparedBy,
}: {
	program?: string | null;
	term?: string | null;
	section?: string | null;
	chair?: string | null;
	preparedBy?: string | null;
}) {
	const items = [
		{ label: "Program", value: program },
		{ label: "Academic Year", value: term },
		{ label: "Class section", value: section },
		{ label: "Program Chair", value: chair },
		{ label: "Prepared by", value: preparedBy },
	].filter((item) => item.value);

	if (items.length === 0) return null;

	return (
		<dl className="bg-card grid gap-4 rounded-2xl border border-border p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-3">
			{items.map((item) => (
				<div className="space-y-0.5" key={item.label}>
					<dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						{item.label}
					</dt>
					<dd className="text-foreground text-sm font-medium">{item.value}</dd>
				</div>
			))}
		</dl>
	);
}
