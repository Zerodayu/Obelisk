/**
 * Approval metadata for a form. Manual forms use the canonical catalog for
 * phase, evidence, retention and deadline; legacy tools keep their fallbacks.
 */

import { approvalRouteFor } from "@lib/forms/approval-routes";
import { manualFormDefinition } from "@lib/forms/manual-catalog";
import {
	type RetentionClass,
	retentionClassForCode,
} from "@lib/validators/retention";
import type { ApproverRole, UserRole } from "@prisma/generated/prisma/enums";

/**
 * Manual-deadline lines, transcribed verbatim from the per-form headings that
 * carry one. Codes absent here have no stated deadline — the row is omitted,
 * not shown as "N/A".
 */
const DEADLINE_FOR_CODE: Record<string, string> = {
	alumni_tracer: "Biennial",
	employer_satisfaction_survey: "Biennial",
	annual_program_report: "Due June 30",
	closing_the_loop: "Due end of each AY",
	systemic_gap_report: "Within 30 days of 3rd consecutive failure",
	capa_plan: "Before next AY opens",
	institutional_review: "Due July 15",
};

export interface FormMeta {
	retention: RetentionClass;
	/**
	 * The manual's "Prepared by: A → B → C" line, split into the roles allowed
	 * to originate the form and the ordered chain that reviews it. Role *codes*
	 * — the caller owns display labels (`ROLE_LABELS` on the frontend).
	 */
	responsibleParty: {
		preparers: readonly UserRole[];
		chain: readonly ApproverRole[];
	};
	/** PDCA phase from the manual, when the code is a canonical form. */
	phase?: string;
	/** Evidence type from the manual, when the code is a canonical form. */
	evidence?: string;
	/** Undefined when the manual states no deadline for this form. */
	deadline?: string;
}

/**
 * Resolve the header metadata for a form code.
 *
 * Unregistered codes fall back through `approvalRouteFor` to the default
 * route, so every submission gets a usable block.
 */
export function formMetaFor(formTypeCode: string): FormMeta {
	const route = approvalRouteFor(formTypeCode);
	const manual = manualFormDefinition(formTypeCode);

	return {
		retention: manual?.retention ?? retentionClassForCode(formTypeCode),
		responsibleParty: {
			preparers: route.preparerRoles,
			chain: route.chain,
		},
		...(manual
			? {
					phase: manual.phase,
					evidence: manual.evidence,
					deadline: manual.deadline,
				}
			: DEADLINE_FOR_CODE[formTypeCode]
				? { deadline: DEADLINE_FOR_CODE[formTypeCode] }
				: {}),
	};
}
