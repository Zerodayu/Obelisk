/**
 * Natural order for outcome codes so CLO2/PLO2 precede CLO10/PLO10.
 * Prisma can only sort these lexicographically, so lists that show codes to a
 * user re-sort in JS with this comparator.
 */
export function codeOrder(a: string, b: string): number {
	return a.localeCompare(b, undefined, { numeric: true });
}
