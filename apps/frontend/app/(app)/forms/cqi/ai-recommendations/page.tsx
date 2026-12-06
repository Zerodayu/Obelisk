import { AiRecommendationsForm } from "@/components/forms/ai-recommendations-form";
import { FormPlaceholder } from "@/components/forms/form-placeholder";
import { featureRoles, formRoles } from "@/lib/role-access";
import { requireRole } from "@/server/auth";

export default async function AiRecommendationsPage() {
	// NOTE: the screen shows the proposal to its CQI reviewers/adopters and to
	// the AI-insight roles (VPAA generates it); only chair/admin can adopt.
	await requireRole([
		...new Set([
			...formRoles("cqi_action_plan"),
			...featureRoles("viewAiInsights"),
		]),
	]);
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
