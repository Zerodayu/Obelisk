import { EscalationKiosk } from "@/components/kiosk/escalation-kiosk";
import { requireRole } from "@/server/auth";

export default async function EscalationWorkflowPage() {
	await requireRole(["dean", "aqau", "vpaa", "system_admin"]);
	return <EscalationKiosk />;
}
