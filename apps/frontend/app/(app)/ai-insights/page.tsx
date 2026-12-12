import { AiInsightsPanel } from "@/components/dashboard/ai-insights";
import { featureRoles } from "@/lib/role-access";
import { requireRole } from "@/server/auth";

/** AI insights — AQAU/VPAA/admin read; VPAA/admin generate (enforced in panel). */
export default async function AiInsightsPage() {
	await requireRole(featureRoles("viewAiInsights"));

	return <AiInsightsPanel />;
}
