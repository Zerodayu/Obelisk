/** NOTE: seeded programs carry name === code ("BSIT"); render the code once. */
export function programLabel(code: string, name?: string | null): string {
	const trimmedCode = code.trim();
	const trimmedName = name?.trim() ?? "";
	if (!trimmedName || trimmedName.toLowerCase() === trimmedCode.toLowerCase()) {
		return trimmedCode;
	}
	return `${trimmedCode} — ${trimmedName}`;
}
