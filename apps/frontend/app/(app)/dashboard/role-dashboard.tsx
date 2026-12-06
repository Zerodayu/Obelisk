import type { ComponentType } from "react";

import { AqauDashboard } from "@/app/(app)/dashboard/aqau-dashboard";
import { DeanDashboard } from "@/app/(app)/dashboard/dean-dashboard";
import { FacultyDashboard } from "@/app/(app)/dashboard/faculty-dashboard";
import { ProgramChairDashboard } from "@/app/(app)/dashboard/program-chair-dashboard";
import { SystemAdminDashboard } from "@/app/(app)/dashboard/system-admin-dashboard";
import { VpaaDashboard } from "@/app/(app)/dashboard/vpaa-dashboard";
import { AcademicContextPicker } from "@/components/dashboard/academic-context";
import { RoleChecklist } from "@/components/dashboard/role-checklist";
import {
	DashboardShell,
	type StatCard,
} from "@/components/dashboard/role-dashboard-shell";
import { SectionContextReset } from "@/components/dashboard/section-context-reset";
import { navSectionsFor } from "@/config/navigation";
import type { ApiUser } from "@/lib/api-client";
import { canAccess, roleLabel } from "@/lib/roles";

interface DashboardConfig {
	title: string;
	description: string;
	component: ComponentType;
}

/**
 * Role → dashboard registry. Adding a role dashboard = add one entry here.
 * `/dashboard` stays a single adaptive route; the page renders whatever
 * component this maps to for the authenticated user.
 */
const ROLE_DASHBOARDS: Record<string, DashboardConfig> = {
	faculty: {
		title: "Faculty Workspace",
		description:
			"Your class sections, raw attainment data, and at-risk watchlist.",
		component: FacultyDashboard,
	},
	program_chair: {
		title: "Program Chair",
		description: "Your program's attainment, targets, approvals, and CQI.",
		component: ProgramChairDashboard,
	},
	dean: {
		title: "Dean",
		description: "Your department's endorsements, budgets, and sign-offs.",
		component: DeanDashboard,
	},
	aqau: {
		title: "AQAU",
		description: "Institution-wide QA oversight and cohort tracking.",
		component: AqauDashboard,
	},
	vpaa: {
		title: "VPAA",
		description: "Institution-wide academic decisions and approvals.",
		component: VpaaDashboard,
	},
	system_admin: {
		title: "System Admin",
		description:
			"Reference data (departments & programs) and role-request administration.",
		component: SystemAdminDashboard,
	},
	user: {
		title: "Getting Started",
		description:
			"Your account has no institutional scope yet. Contact your administrator.",
		component: UserPlaceholderDashboard,
	},
};

function UserPlaceholderDashboard() {
	return (
		<p className="text-muted-foreground text-sm">
			No program, department, or class section is assigned to your account.
		</p>
	);
}

/**
 * Scope badge text derived from the session user's institutional links.
 *
 * Mirrors the backend's unit scope (`apps/backend/lib/unit-scope.ts`): faculty
 * and program chairs read their own program, a dean its own department, and
 * institution-wide roles (AQAU/VPAA/admin) carry no chip at all. A scoped
 * role with no unit on file says so instead of claiming a scope it does not
 * have — the backend fails those sessions closed to their own rows.
 */
function scopeLabelFor(user: ApiUser): string | undefined {
	if (user.role === "faculty" || user.role === "program_chair") {
		return user.programId ? "Own Program" : "Program unassigned";
	}
	if (user.role === "dean") {
		return user.departmentId ? "Own Department" : "Department unassigned";
	}
	return undefined;
}

export function RoleDashboard({ user }: { user: ApiUser }) {
	const config = ROLE_DASHBOARDS[user.role] ?? ROLE_DASHBOARDS.user;
	const Scope = config.component;
	const stats: StatCard[] = [];
	// A class section only means something for the capture workflow, so only
	// capture roles get the section select (dean/AQAU/VPAA operate above it).
	const needsSectionPicker = canAccess(user.role, "captureClassRecords");
	const showsSectionPicker =
		navSectionsFor(user.role).length > 0 && needsSectionPicker;

	return (
		<DashboardShell
			title={`${config.title} — ${roleLabel(user.role)}`}
			scopeLabel={scopeLabelFor(user)}
			description={config.description}
			stats={stats}
		>
			{/* NOTE: without a visible section picker a persisted section would
          silently scope the dashboard charts. */}
			<SectionContextReset enabled={!showsSectionPicker} />
			{/* One shared context picker for every form — preparer roles only
          (pure reviewers like VPAA/AQAU have no catalog to bind it to). */}
			{navSectionsFor(user.role).length > 0 && (
				<AcademicContextPicker hideSectionSelector={!needsSectionPicker} />
			)}
			<Scope />
			{/* Compact collapsed-by-default workflow guide (config/role-duties.ts → lib/duty-status.ts). */}
			<RoleChecklist role={user.role} />
		</DashboardShell>
	);
}
