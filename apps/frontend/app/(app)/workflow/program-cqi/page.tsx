import { ProgramCqiKiosk } from "@/components/kiosk/program-cqi-kiosk";
import { requireRole } from "@/server/auth";

export default async function ProgramCqiWorkflowPage() {
	await requireRole(["program_chair", "dean", "system_admin"]);
	return <ProgramCqiKiosk />;
}
