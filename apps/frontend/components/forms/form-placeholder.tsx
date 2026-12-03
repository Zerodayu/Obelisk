import { PendingSection } from "@/components/dashboard/role-dashboard-shell";

import { FormDocument } from "./form-document";

/**
 * Shared scaffold for a form screen. `FormDocument` owns the document header,
 * the program-identification block, and the `?submission=<id>` read-only view;
 * screens pass their body as children.
 */
export function FormPlaceholder({
	title,
	code,
	pdcaStage,
	description,
	details,
	children,
}: {
	title: string;
	code: string;
	pdcaStage: string;
	description?: string;
	details?: string;
	children?: React.ReactNode;
}) {
	return (
		<FormDocument
			code={code}
			description={description}
			details={details}
			pdcaStage={pdcaStage}
			title={title}
		>
			{children ?? <PendingSection label={`${title} screen`} />}
		</FormDocument>
	);
}
