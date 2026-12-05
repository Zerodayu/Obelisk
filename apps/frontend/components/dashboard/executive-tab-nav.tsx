"use client";

import { Badge } from "@/components/reui/badge";

export type ExecutiveTabId = "compliance" | "cqi" | "decisions";

export interface ExecutiveTabOption {
	id: ExecutiveTabId;
	label: string;
	badge?: string | number;
	badgeVariant?:
		| "warning-light"
		| "destructive-light"
		| "success-light"
		| "outline";
}

/**
 * Shared 3-tab segmented header directly attached to the active oversight
 * workspace below (`InstitutionalManagementReview` F41 and `CqiInstitutionalReport`).
 */
export function ExecutiveTabNav({
	activeTab,
	onTabChange,
	tabs,
}: {
	activeTab: ExecutiveTabId;
	onTabChange: (tab: ExecutiveTabId) => void;
	tabs: ExecutiveTabOption[];
}) {
	return (
		<div
			aria-label="Oversight view sections"
			className="flex flex-wrap gap-1.5 rounded-t-xl border border-b-0 border-slate-200 bg-slate-50/80 px-3 pt-2.5"
			role="tablist"
		>
			{tabs.map((tab) => {
				const active = tab.id === activeTab;
				return (
					<button
						aria-selected={active}
						className={`-mb-px inline-flex items-center gap-2 rounded-t-lg border px-4 py-2.5 text-xs font-medium transition-colors ${
							active
								? "border-slate-200 border-b-white bg-white text-slate-900 shadow-xs"
								: "border-transparent bg-transparent text-slate-600 hover:bg-white/60 hover:text-slate-900"
						}`}
						key={tab.id}
						onClick={() => onTabChange(tab.id)}
						role="tab"
						type="button"
					>
						<span>{tab.label}</span>
						{tab.badge !== undefined && tab.badge !== "" ? (
							<Badge radius="full" variant={tab.badgeVariant ?? "outline"}>
								{tab.badge}
							</Badge>
						) : null}
					</button>
				);
			})}
		</div>
	);
}
