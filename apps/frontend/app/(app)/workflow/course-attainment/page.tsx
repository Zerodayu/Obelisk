import { CourseAttainmentKiosk } from "@/components/kiosk/course-attainment-kiosk";
import { requireRole } from "@/server/auth";

export default async function CourseAttainmentWorkflowPage() {
	await requireRole(["faculty", "program_chair", "system_admin"]);
	return <CourseAttainmentKiosk />;
}
