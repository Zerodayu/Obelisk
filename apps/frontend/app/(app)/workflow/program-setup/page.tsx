import { ProgramSetupKiosk } from "@/components/kiosk/program-setup-kiosk";
import { requireRole } from "@/server/auth";

export default async function ProgramSetupWorkflowPage() {
	await requireRole(["program_chair", "dean", "system_admin"]);
	return <ProgramSetupKiosk />;
}
