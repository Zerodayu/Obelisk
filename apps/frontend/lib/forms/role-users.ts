/** Pure helpers for mapping printed signature roles to user-name options. */

export type RoleUserKind = "chair" | "dean" | "aqau" | "vpaa";
export type RoleUserOption = { value: string; label: string; group?: string };

/**
 * Role-name fields whose key ends in an office get a user dropdown.
 * NOTE: dates, notes and panel/chair labels stay text — they are not office names.
 */
export function fieldRoleKind(key: string): RoleUserKind | null {
	const leaf = key.split(".").at(-1) ?? "";
	if (leaf === "dean") return "dean";
	if (leaf === "programChair") return "chair";
	if (leaf === "aqau") return "aqau";
	if (leaf === "vpaa") return "vpaa";
	return null;
}

/** Printed group heading for each role kind. */
export const ROLE_LABELS: Record<RoleUserKind, string> = {
	chair: "Program Chair",
	dean: "Dean",
	aqau: "AQAU",
	vpaa: "VPAA",
};

/**
 * Map a printed signature role to every user list it needs, in label order —
 * e.g. "Dean/Progchair" resolves to both dean and chair.
 */
export function roleUserKinds(role: string): RoleUserKind[] {
	const label = role.toLowerCase();
	return (
		[
			["aqau", label.indexOf("aqau")],
			["vpaa", label.indexOf("vpaa")],
			["chair", label.indexOf("chair")],
			["dean", label.indexOf("dean")],
		] as Array<[RoleUserKind, number]>
	)
		.filter(([, position]) => position >= 0)
		.sort(([, a], [, b]) => a - b)
		.map(([kind]) => kind);
}

/** Grouped options for a signature slot, labeled by role. */
export function roleUserOptionsFor(
	role: string,
	options: Record<RoleUserKind, RoleUserOption[]>,
): RoleUserOption[] {
	return roleUserKinds(role).flatMap((kind) =>
		options[kind].map((option) => ({ ...option, group: ROLE_LABELS[kind] })),
	);
}
