import { screenRoles } from "@/lib/role-access";
import { requireRole } from "@/server/auth";

/** Role gate for filed approvals; the page restricts upload/edit mode further. */
export default async function CloRawDataLayout({
	children,
}: Readonly<{ children: React.ReactNode }>) {
	await requireRole(screenRoles("clo_raw_data"));
	return children;
}
