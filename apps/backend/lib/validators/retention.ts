import { MANUAL_FORMS } from "@lib/forms/manual-catalog";

export const RETENTION_FIVE_YEARS = "5 years";
export const RETENTION_PERMANENT = "Permanent";

export const RETENTION_CLASSES = [
	RETENTION_FIVE_YEARS,
	RETENTION_PERMANENT,
] as const;
export type RetentionClass = (typeof RETENTION_CLASSES)[number];

/**
 * Forms that hold longitudinal/institutional audit evidence and therefore
 * carry the Permanent retention class and strict audit-trail requirement.
 */
// NOTE: the manual catalog is the source of truth for form retention.
export const PERMANENT_FORM_CODES = MANUAL_FORMS.filter(
	(form) => form.retention === RETENTION_PERMANENT,
).map((form) => form.code);

export type PermanentFormCode = (typeof PERMANENT_FORM_CODES)[number];

export function retentionClassForCode(code: string): RetentionClass {
	return (PERMANENT_FORM_CODES as readonly string[]).includes(code)
		? RETENTION_PERMANENT
		: RETENTION_FIVE_YEARS;
}
