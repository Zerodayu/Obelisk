/** Pure label builder for the manual's "Responsible party" header line. */

import { roleLabel, type UserRole } from "@/lib/roles";

/**
 * NOTE: preparers are an unordered allow-list; only the chain is a hand-off.
 * Joining both with arrows makes non-approvers look like approval rungs.
 */
export function responsiblePartyLabel(
	preparers: readonly string[],
	chain: readonly string[],
): string {
	const label = (role: string) => roleLabel(role as UserRole);
	return [preparers.map(label).join(" / "), chain.map(label).join(" → ")]
		.filter(Boolean)
		.join(" → ");
}
