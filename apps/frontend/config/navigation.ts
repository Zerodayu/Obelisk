/**
 * Obelisk navigation & route registry — the single source of truth for what
 * appears in the sidebar and which routes each role may reach.
 *
 * Adding a role or a route = add/edit one entry here (plus the corresponding
 * page under `app/`). Form items carry a stable `code`; their per-form
 * **nav** visibility derives from `FORM_ACCESS[code].preparers` in
 * `lib/role-access.ts` (mirrors the backend approval-routes registry) — a
 * role sees only the forms it prepares, not every form it merely reviews —
 * unless the item carries an explicit `roles`, which wins (a screen narrower
 * than its preparers, e.g. the class-record upload screen).
 * The sidebar leads with the per-role duty steps from `config/role-duties.ts`
 * (`sidebarNavFor`) and follows with that catalog; the dashboard checklist
 * reads the same duty registry. The sidebar, archive/form gates, and any
 * future breadcrumbs all derive from this. Backend still enforces authority;
 * this drives navigation and rendering only.
 *
 * Pure config module (`.ts`): icons are referenced as components, not JSX, so
 * consumers render `<item.icon />` themselves.
 */

import {
	ArchiveIcon,
	BarChart3Icon,
	BookOpenIcon,
	CalendarDaysIcon,
	CalendarRangeIcon,
	ClipboardCheckIcon,
	ClipboardListIcon,
	FileChartColumnIcon,
	FileTextIcon,
	LandmarkIcon,
	LayoutDashboardIcon,
	ListChecksIcon,
	type LucideIcon,
	RefreshCwIcon,
	ScrollTextIcon,
	SparklesIcon,
	StarIcon,
	TargetIcon,
	WalletIcon,
} from "lucide-react";

import { titleForCode } from "@/lib/forms/layouts";
import {
	APPROVER_ROLES,
	ARCHIVE_ROLES,
	ARCHIVE_VIEW_ROLES,
	CLASS_RECORD_SCREEN_ROLES,
	CLO_MANAGEMENT_ROLES,
	PLO_MANAGEMENT_ROLES,
	featureRoles,
	preparerRoles,
	screenRoles,
	type UserRole,
} from "@/lib/role-access";
import { hasAccess } from "@/lib/roles";
import { app } from "@/utils/app-info";

export interface NavChild {
	title: string;
	url: string;
	/**
	 * Explicit allow-list roles; empty/absent = any authenticated role.
	 * An explicit list **wins** over a `code`'s derived roles — use it to
	 * narrow a form screen below its preparers (e.g. the class-record upload
	 * screen, `CLASS_RECORD_SCREEN_ROLES`). Otherwise items carrying a `code`
	 * derive their roles from `preparerRoles(code)` in `lib/role-access.ts`
	 * (the form's preparers).
	 */
	roles?: readonly UserRole[];
	/**
	 * Stable snake_case `FormType.code` for form screens — used by the
	 * submission inboxes to link a record back to its screen, and to derive
	 * per-form role visibility from `lib/role-access.ts`.
	 */
	code?: string;
}

export interface NavItem extends NavChild {
	icon?: LucideIcon;
	collapse?: boolean;
	children?: NavChild[];
}

export interface NavSection {
	label?: string;
	kind?: "forms" | "tools" | "supporting";
	items: NavItem[];
}

function formItem(
	code: string,
	url: string,
	icon: LucideIcon,
	roles?: readonly UserRole[],
): NavItem {
	return {
		title: titleForCode(code),
		url,
		icon,
		code,
		...(roles ? { roles } : {}),
	};
}

const manualUrl = (code: string) => `/forms/manual/${code}`;

/** Canonical manual forms, each listed separately in document order. */
const FORM_SECTIONS: NavSection[] = [
	{
		label: "Plan & Design",
		kind: "forms",
		items: [
			formItem(
				"program_outcomes_matrix",
				manualUrl("program_outcomes_matrix"),
				BookOpenIcon,
			),
			formItem("plo_peo_matrix", manualUrl("plo_peo_matrix"), TargetIcon),
			formItem("curriculum_map", "/forms/plan/curriculum-map", BookOpenIcon),
			formItem(
				"portfolio_roadmap",
				manualUrl("portfolio_roadmap"),
				FileChartColumnIcon,
			),
			formItem(
				"assessment_calendar",
				"/forms/plan/assessment-calendar",
				CalendarRangeIcon,
			),
			formItem(
				"rubric_test_bank_registry",
				manualUrl("rubric_test_bank_registry"),
				ClipboardListIcon,
			),
		],
	},
	{
		label: "Delivery & Course Evidence",
		kind: "forms",
		items: [
			formItem(
				"cqi_implementation_monitoring",
				manualUrl("cqi_implementation_monitoring"),
				ListChecksIcon,
			),
			formItem(
				"curriculum_evaluation_summary",
				manualUrl("curriculum_evaluation_summary"),
				ClipboardCheckIcon,
			),
			formItem(
				"ojt_supervisor_evaluation",
				manualUrl("ojt_supervisor_evaluation"),
				ClipboardCheckIcon,
			),
			formItem(
				"portfolio_assessment_record",
				"/forms/check/portfolio-assessment",
				FileChartColumnIcon,
			),
			formItem(
				"capstone_panel_evaluation",
				"/forms/check/capstone-panel",
				ListChecksIcon,
			),
			formItem(
				"ojt_satisfactory_summary",
				manualUrl("ojt_satisfactory_summary"),
				BarChart3Icon,
			),
			formItem(
				"mid_cycle_attainment",
				"/forms/check/mid-cycle-attainment",
				WalletIcon,
			),
			formItem(
				"clo_achievement_survey",
				manualUrl("clo_achievement_survey"),
				ClipboardListIcon,
			),
			formItem(
				"clo_perception_survey",
				"/forms/check/clo-perception-survey",
				ClipboardListIcon,
			),
			formItem(
				"multi_section_clo_consolidation",
				manualUrl("multi_section_clo_consolidation"),
				BarChart3Icon,
			),
			formItem(
				"clo_attainment_summary",
				"/forms/attainment/clo-attainment-summary",
				BarChart3Icon,
			),
			formItem(
				"course_assessment_report",
				"/forms/course-assessment-report",
				FileChartColumnIcon,
			),
			formItem(
				"student_plo_profile",
				manualUrl("student_plo_profile"),
				ClipboardListIcon,
			),
		],
	},
	{
		label: "Exit & Stakeholder Feedback",
		kind: "forms",
		items: [
			formItem(
				"student_exit_questionnaire",
				manualUrl("student_exit_questionnaire"),
				ClipboardListIcon,
			),
			formItem(
				"student_exit_survey",
				"/forms/check/student-exit-survey",
				ClipboardListIcon,
			),
			formItem(
				"student_exit_interview",
				manualUrl("student_exit_interview"),
				ClipboardListIcon,
			),
			formItem(
				"exit_interview_tabulation",
				manualUrl("exit_interview_tabulation"),
				BarChart3Icon,
			),
			formItem(
				"alumni_attainment_survey",
				manualUrl("alumni_attainment_survey"),
				ClipboardListIcon,
			),
			formItem("alumni_tracer", manualUrl("alumni_tracer"), BarChart3Icon),
			formItem(
				"industry_partner_survey",
				manualUrl("industry_partner_survey"),
				ClipboardListIcon,
			),
			formItem(
				"employer_validation_survey",
				manualUrl("employer_validation_survey"),
				ClipboardListIcon,
			),
			formItem(
				"employer_satisfaction_survey",
				manualUrl("employer_satisfaction_survey"),
				BarChart3Icon,
			),
		],
	},
	{
		label: "Program Attainment & CQI",
		kind: "forms",
		items: [
			formItem(
				"plo_attainment_summary",
				"/forms/attainment/plo-attainment-summary",
				BarChart3Icon,
			),
			formItem(
				"cohort_tracking",
				"/forms/attainment/cohort-tracking",
				LandmarkIcon,
			),
			formItem("plo_gap_analysis", "/forms/cqi/plo-gap-analysis", TargetIcon),
			formItem("cqi_action_plan", "/forms/cqi/cqi-action-plan", ListChecksIcon),
			formItem(
				"annual_program_report",
				"/forms/cqi/annual-program-report",
				FileTextIcon,
			),
			formItem(
				"closing_the_loop",
				"/forms/cqi/closing-the-loop",
				RefreshCwIcon,
			),
			formItem(
				"peo_attainment_report",
				manualUrl("peo_attainment_report"),
				BarChart3Icon,
			),
		],
	},
	{
		label: "Institutional Validation",
		kind: "forms",
		items: [
			formItem(
				"pac_validation_record",
				manualUrl("pac_validation_record"),
				ClipboardCheckIcon,
			),
			formItem(
				"college_pac_peo_summary",
				manualUrl("college_pac_peo_summary"),
				LandmarkIcon,
			),
		],
	},
	{
		label: "Escalation & Review",
		kind: "forms",
		items: [
			formItem(
				"systemic_gap_report",
				"/forms/periodic/systemic-gap-report",
				TargetIcon,
			),
			formItem("capa_plan", "/forms/periodic/capa-plan", ListChecksIcon),
			formItem(
				"institutional_review",
				"/forms/periodic/institutional-review",
				LandmarkIcon,
			),
		],
	},
];

const TOOL_SECTIONS: NavSection[] = [
	{
		label: "Tools",
		kind: "tools",
		items: [
			{
				// NOTE: keeps `code` so `formPathByCode` still links inbox rows here.
				title: "Class Records Upload",
				url: "/forms/clo-raw-data",
				icon: ClipboardListIcon,
				code: "clo_raw_data",
				// Same gate as the screen (`CLASS_RECORD_SCREEN_ROLES`).
				roles: CLASS_RECORD_SCREEN_ROLES,
			},
			{
				title: "AI Proposal & Adopt",
				url: "/forms/cqi/ai-recommendations",
				icon: StarIcon,
				roles: [
					"program_chair",
					"dean",
					"aqau",
					"vpaa",
					"system_admin",
				] as const,
			},
			{
				title: "CLO Management",
				url: "/clo-management",
				icon: ListChecksIcon,
				roles: CLO_MANAGEMENT_ROLES,
			},
			{
				title: "PLO Management",
				url: "/plo-management",
				icon: ListChecksIcon,
				roles: PLO_MANAGEMENT_ROLES,
			},
		],
	},
];

const SUPPORTING_SECTIONS: NavSection[] = [
	{
		label: "Supporting Records",
		kind: "supporting",
		items: [
			formItem(
				"target_setting_matrix",
				"/forms/plan/target-setting-matrix",
				TargetIcon,
			),
			formItem(
				"assessment_budget",
				"/forms/plan/assessment-budget",
				CalendarDaysIcon,
			),
			formItem(
				"peer_observation",
				"/forms/check/peer-observation",
				ClipboardCheckIcon,
			),
			formItem(
				"exhibition_feedback",
				"/forms/check/exhibition-feedback",
				StarIcon,
			),
			formItem(
				"resource_monitoring",
				"/forms/periodic/resource-monitoring",
				WalletIcon,
			),
			formItem("action_taken", "/forms/cqi/action-taken", ClipboardCheckIcon),
		],
	},
];

// NOTE: non-form tools lead the catalog — the sidebar shows Workspace, then
// Tools, then the form groups.
const ALL_SECTIONS = [
	...TOOL_SECTIONS,
	...FORM_SECTIONS,
	...SUPPORTING_SECTIONS,
];

/**
 * Stable form code → screen path, for linking inbox rows back to their form
 * screen. Codes without a built screen (periodic forms, `stakeholder_
 * consultation`) are absent — render those rows unlinked.
 */
export const formPathByCode: Record<string, string> = Object.fromEntries(
	ALL_SECTIONS.flatMap((section) =>
		section.items
			.filter((item) => item.code)
			.map((item) => [item.code as string, item.url]),
	),
);

/**
 * Effective allow-list for a nav item: an explicit `roles` list wins (it can
 * narrow a form screen below its preparers, e.g. the class-record upload
 * screen); otherwise form screens derive from `preparerRoles(code)` (the
 * form's preparers — what a role *does*) in `lib/role-access.ts`, and items
 * without a code fall back to their explicit `roles` (absent = any
 * authenticated). Chain-only visibility is deliberately excluded here:
 * approvers reach those screens from the approval inbox, which links through
 * `formPathForCode`.
 */
function rolesFor(item: NavChild): readonly UserRole[] | undefined {
	if (item.roles) return item.roles;
	if (item.code) return preparerRoles(item.code);
	return undefined;
}

/**
 * Role-aware screen path for a stable form code — `formPathByCode`, filtered
 * by `screenRoles(code)` (the screen's **route gate**, not its preparers).
 *
 * Use this for links rendered to an arbitrary role (the approval/evidence
 * panels' "Open form screen"): approvers keep their link to every screen the
 * route gate lets them open, while a screen gated narrower than its form —
 * the class-record upload screen (`clo_raw_data` → `CLASS_RECORD_SCREEN_ROLES`)
 * — never dead-ends a reviewer on a redirect to `/dashboard`.
 */
export function formPathForCode(
	code: string,
	role: UserRole | undefined,
): string | undefined {
	const path = formPathByCode[code];
	if (!path) return undefined;
	return hasAccess(role, screenRoles(code)) ? path : undefined;
}

function allowRoles(item: NavChild, role: UserRole): boolean {
	return hasAccess(role, rolesFor(item));
}

/** Does the item (or any child) remain visible for the given role? */
export function itemVisible(item: NavItem, role: UserRole): boolean {
	if (allowRoles(item, role)) return true;
	return (item.children ?? []).some((child) => allowRoles(child, role));
}

/**
 * Filter the registry down to the forms the role **prepares**, preserving the
 * grouping structure. Any item the role neither prepares — nor can reach
 * through an accessible child — is dropped, so empty groups disappear and a
 * role with no matching items gets no catalog at all. Tools are filtered too,
 * so a reviewer role can still get a catalog through its tool items.
 */
export function navSectionsFor(
	role: UserRole,
	kind?: NavSection["kind"],
): NavSection[] {
	const result: NavSection[] = [];
	for (const group of ALL_SECTIONS) {
		if (kind && group.kind !== kind) continue;
		const items = group.items.filter((item) => itemVisible(item, role));
		if (items.length === 0) continue;
		result.push({ ...group, items });
	}
	return result;
}

// --- Sidebar payload --------------------------------------------------------

/**
 * Sidebar payload: the flat PDCA catalog. The numbered duty steps are no
 * longer rendered in the sidebar — they live on the dashboard "What you need
 * to do" card (`role-checklist.tsx`).
 */
export function sidebarNavFor(role: UserRole): NavSection[] {
	return navSectionsFor(role);
}

/** Top-level destinations for the Workspace group of the sidebar. */
export function workspaceNav(role: UserRole): NavItem[] {
	const items: NavItem[] = [
		{ title: "Dashboard", url: "/dashboard", icon: LayoutDashboardIcon },
	];
	// NOTE: the system admin's only screens are reference data (programs &
	// departments) and role requests — both panels on `/dashboard` — so it gets
	// no academic workflow nav (submissions, approvals, archives, audit) for now.
	if (role === "system_admin") {
		// NOTE: admins also generate AI insights, so the tab stays reachable.
		items.push({
			title: "AI Insights",
			url: "/ai-insights",
			icon: SparklesIcon,
		});
		return items;
	}
	// NOTE: CLO/PLO management lives in the Tools section, not Workspace.
	if (role !== "vpaa") {
		items.push({
			title: "My Submissions",
			url: "/submissions",
			icon: FileTextIcon,
		});
	}
	if (hasAccess(role, ARCHIVE_ROLES))
		items.push({
			title: "Submissions",
			url: "/all-submissions",
			icon: FileTextIcon,
		});
	if (hasAccess(role, APPROVER_ROLES))
		items.push({
			title: "Pending Approvals",
			url: "/approvals",
			icon: ClipboardCheckIcon,
		});
	if (hasAccess(role, ARCHIVE_VIEW_ROLES))
		items.push({ title: "Archives", url: "/archives", icon: ArchiveIcon });
	// NOTE: institution-wide CQI report — gate on the same feature as its page.
	if (hasAccess(role, featureRoles("viewCqiInstitutionalReport")))
		items.push({
			title: "CQI Institutional Report",
			url: "/reports/cqi-institutional",
			icon: FileChartColumnIcon,
		});
	// NOTE: same gate as the `/ai-insights` page (viewAiInsights).
	if (hasAccess(role, featureRoles("viewAiInsights")))
		items.push({
			title: "AI Insights",
			url: "/ai-insights",
			icon: SparklesIcon,
		});
	// NOTE: visible to every role — the backend serves self-scoped rows only,
	// vpaa/system_admin get the full waterfall (viewAllAuditLogs).
	items.push({ title: "Audit Logs", url: "/audit-logs", icon: ScrollTextIcon });
	return items;
}

/** Flatten every link (workspace + catalog children) for title lookup. */
const ALL_LINKS: { title: string; url: string }[] = [
	...workspaceRootLinks(),
	...ALL_SECTIONS.flatMap((section) =>
		section.items.flatMap((item: NavItem) => [
			{ title: item.title, url: item.url },
			...(item.children ?? []).map((child) => ({
				title: child.title,
				url: child.url,
			})),
		]),
	),
];

function workspaceRootLinks() {
	return [
		{ title: "Dashboard", url: "/dashboard" },
		{
			title: "Course Attainment & Reporting",
			url: "/workflow/course-attainment",
		},
		{ title: "Program Outcomes & Setup", url: "/workflow/program-setup" },
		{ title: "Program PLO & CQI Cycle", url: "/workflow/program-cqi" },
		{ title: "College Validation & Escalation", url: "/workflow/escalation" },
		{ title: "CLO Management", url: "/clo-management" },
		{ title: "PLO Management", url: "/plo-management" },
		{ title: "My Submissions", url: "/submissions" },
		{ title: "Submissions", url: "/all-submissions" },
		{ title: "Pending Approvals", url: "/approvals" },
		{ title: "Archives", url: "/archives" },
		{ title: "CQI Institutional Report", url: "/reports/cqi-institutional" },
		{ title: "AI Insights", url: "/ai-insights" },
		{ title: "Audit Logs", url: "/audit-logs" },
	];
}

/**
 * Clean role-specific guided workflow navigation for the left sidebar, replacing
 * the 49-item multi-group form dump while preserving `ALL_SECTIONS` /
 * `formPathByCode` for deep-links from `/approvals`, `/submissions`, and `/audit-logs`.
 */
export function kioskSidebarNavFor(role: UserRole): NavItem[] {
	switch (role) {
		case "faculty":
			return [
				{ title: "Dashboard", url: "/dashboard", icon: LayoutDashboardIcon },
				{
					title: "Course Attainment & Reporting",
					url: "/workflow/course-attainment",
					icon: ClipboardListIcon,
				},
				{
					title: "CLO Management",
					url: "/clo-management",
					icon: ListChecksIcon,
				},
				{ title: "My Submissions", url: "/submissions", icon: FileTextIcon },
			];
		case "program_chair":
			return [
				{ title: "Dashboard", url: "/dashboard", icon: LayoutDashboardIcon },
				{
					title: "Pending Approvals",
					url: "/approvals",
					icon: ClipboardCheckIcon,
				},
				{
					title: "Program Outcomes & Setup",
					url: "/workflow/program-setup",
					icon: BookOpenIcon,
				},
				{
					title: "Program PLO & CQI Cycle",
					url: "/workflow/program-cqi",
					icon: TargetIcon,
				},
				{ title: "Submissions", url: "/submissions", icon: FileTextIcon },
			];
		case "dean":
			return [
				{ title: "Dashboard", url: "/dashboard", icon: LayoutDashboardIcon },
				{
					title: "Pending Approvals",
					url: "/approvals",
					icon: ClipboardCheckIcon,
				},
				{
					title: "College Validation & Escalation",
					url: "/workflow/escalation",
					icon: LandmarkIcon,
				},
				...(hasAccess(role, featureRoles("viewCqiInstitutionalReport"))
					? [
							{
								title: "CQI Institutional Report",
								url: "/reports/cqi-institutional",
								icon: FileChartColumnIcon,
							},
						]
					: []),
				{ title: "Submissions", url: "/submissions", icon: FileTextIcon },
			];
		case "aqau":
			return [
				{ title: "Dashboard", url: "/dashboard", icon: LayoutDashboardIcon },
				{
					title: "Pending Approvals",
					url: "/approvals",
					icon: ClipboardCheckIcon,
				},
				{
					title: "CQI Institutional Report",
					url: "/reports/cqi-institutional",
					icon: FileChartColumnIcon,
				},
				{ title: "AI Insights", url: "/ai-insights", icon: SparklesIcon },
				{
					title: "Institutional Review (F41)",
					url: "/forms/periodic/institutional-review",
					icon: LandmarkIcon,
				},
				{
					title: "Closing-the-Loop (F30)",
					url: "/forms/cqi/closing-the-loop",
					icon: RefreshCwIcon,
				},
				{ title: "Archives", url: "/archives", icon: ArchiveIcon },
				{ title: "Submissions", url: "/submissions", icon: FileTextIcon },
			];
		case "vpaa":
			return [
				{ title: "Dashboard", url: "/dashboard", icon: LayoutDashboardIcon },
				{
					title: "Pending Approvals",
					url: "/approvals",
					icon: ClipboardCheckIcon,
				},
				{
					title: "CQI Institutional Report",
					url: "/reports/cqi-institutional",
					icon: FileChartColumnIcon,
				},
				{ title: "AI Insights", url: "/ai-insights", icon: SparklesIcon },
				{ title: "Archives", url: "/archives", icon: ArchiveIcon },
				{ title: "Audit Logs", url: "/audit-logs", icon: ScrollTextIcon },
				{ title: "Submissions", url: "/all-submissions", icon: FileTextIcon },
			];
		case "system_admin":
			return [
				{ title: "Dashboard", url: "/dashboard", icon: LayoutDashboardIcon },
				{
					title: "Course Attainment & Reporting",
					url: "/workflow/course-attainment",
					icon: ClipboardListIcon,
				},
				{
					title: "Program Outcomes & Setup",
					url: "/workflow/program-setup",
					icon: BookOpenIcon,
				},
				{
					title: "Program PLO & CQI Cycle",
					url: "/workflow/program-cqi",
					icon: TargetIcon,
				},
				{
					title: "College Validation & Escalation",
					url: "/workflow/escalation",
					icon: LandmarkIcon,
				},
				{
					title: "CLO Management",
					url: "/clo-management",
					icon: ListChecksIcon,
				},
				{
					title: "PLO Management",
					url: "/plo-management",
					icon: ListChecksIcon,
				},
				{
					title: "CQI Institutional Report",
					url: "/reports/cqi-institutional",
					icon: FileChartColumnIcon,
				},
				{ title: "AI Insights", url: "/ai-insights", icon: SparklesIcon },
				{ title: "Audit Logs", url: "/audit-logs", icon: ScrollTextIcon },
				{ title: "Submissions", url: "/all-submissions", icon: FileTextIcon },
			];
		default:
			return [
				{ title: "Dashboard", url: "/dashboard", icon: LayoutDashboardIcon },
			];
	}
}

/** Best-match page title for a given pathname, for headers/breadcrumbs. */
export function titleForPathname(pathname: string): string {
	let best: { title: string; url: string } | undefined;
	for (const link of ALL_LINKS) {
		if (pathname === link.url || pathname.startsWith(`${link.url}/`)) {
			if (!best || link.url.length > best.url.length) best = link;
		}
	}
	return best?.title ?? app.title;
}
