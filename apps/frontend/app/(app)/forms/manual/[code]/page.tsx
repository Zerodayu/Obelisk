import { notFound } from "next/navigation";

import { FormPlaceholder } from "@/components/forms/form-placeholder";
import { GenericManualForm } from "@/components/forms/generic-manual-form";
import { layoutForCode } from "@/lib/forms/layouts";
import { formRoles } from "@/lib/role-access";
import { requireRole } from "@/server/auth";

export default async function ManualFormPage({
	params,
}: {
	params: Promise<{ code: string }>;
}) {
	const { code } = await params;
	const layout = layoutForCode(code);
	if (!layout) notFound();
	await requireRole(formRoles(code));
	const phase =
		layout.metadata?.find((item) => item.label.toLowerCase().includes("phase"))
			?.value ?? "FORM";
	return (
		<FormPlaceholder
			title={layout.title}
			code={code}
			pdcaStage={phase}
			description={layout.purpose}
		>
			<GenericManualForm code={code} />
		</FormPlaceholder>
	);
}
