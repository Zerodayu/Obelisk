import { AiRecommendationsForm } from "@/components/forms/ai-recommendations-form";
import { FormPlaceholder } from "@/components/forms/form-placeholder";
import { formRoles } from "@/lib/role-access";
import { requireRole } from "@/server/auth";

export default async function AiRecommendationsPage() {
	await requireRole(formRoles("cqi_action_plan"));
	return (
		<FormPlaceholder
			code="cqi_action_plan"
			pdcaStage="ACT"
			title="AI Proposal & Adopt"
			description="Institutional AI proposal and the chair's CQI adoption step."
		>
			<AiRecommendationsForm />
		</FormPlaceholder>
	);
}
