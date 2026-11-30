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
		<dl className="text-muted-foreground flex flex-wrap gap-x-6 gap-y-1 text-sm">
			{items.map((item) => (
				<div className="flex gap-1.5" key={item.label}>
					<dt>{item.label}</dt>
					<dd className="text-foreground font-medium">{item.value}</dd>
				</div>
			))}
		</dl>
	);
}
