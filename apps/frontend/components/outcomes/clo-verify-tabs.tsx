"use client";

import { type ReactNode, useEffect, useState } from "react";

import { CloPloMapPanel } from "@/components/forms/clo-plo-map-panel";
import { ContextRequired } from "@/components/forms/context-required";
import { StepPanel } from "@/components/kiosk/kiosk-shell";
import { CloManagementPanel } from "@/components/outcomes/clo-management-panel";

type CloTab = "clos" | "map";

const TABS: { id: CloTab; label: string }[] = [
	{ id: "clos", label: "Course CLOs" },
	{ id: "map", label: "CLO–PLO Connections" },
];

/**
 * The two-tab CLO / CLO→PLO workspace shared by the kiosk's "Verify CLOs & Map"
 * step and the full `/clo-management` page. Panels stay mounted once visited.
 */
export function CloVerifyTabs({
	programId,
	termId,
	cloCount,
	mapCount,
	headerExtra,
	footer,
}: {
	programId: string;
	termId: string;
	cloCount?: number | null;
	mapCount?: number | null;
	headerExtra?: ReactNode;
	footer?: ReactNode;
}) {
	const [tab, setTab] = useState<CloTab>("clos");
	const [visited, setVisited] = useState<Set<CloTab>>(() => new Set(["clos"]));

	// NOTE: a new program/term context starts the tab set over.
	useEffect(() => {
		setTab("clos");
		setVisited(new Set(["clos"]));
	}, [programId, termId]);

	const counts: Record<CloTab, number | null | undefined> = {
		clos: cloCount,
		map: mapCount,
	};

	const selectTab = (next: CloTab) => {
		setTab(next);
		setVisited((prev) => new Set([...prev, next]));
	};

	return (
		<div className="space-y-5">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="bg-card/90 inline-flex items-center rounded-xl border p-1">
					{TABS.map(({ id, label }) => (
						<button
							key={id}
							type="button"
							onClick={() => selectTab(id)}
							className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
								tab === id
									? "bg-blue-50 text-blue-950 shadow-xs dark:bg-blue-900/50 dark:text-blue-100"
									: "text-muted-foreground hover:text-foreground"
							}`}
						>
							{label}
							{counts[id] != null ? ` (${counts[id]})` : ""}
						</button>
					))}
				</div>
				{headerExtra}
			</div>

			<StepPanel active={tab === "clos"} visited={visited.has("clos")}>
				<CloManagementPanel active={tab === "clos"} />
			</StepPanel>
			<StepPanel active={tab === "map"} visited={visited.has("map")}>
				{programId.trim() && termId.trim() ? (
					<CloPloMapPanel
						programId={programId}
						termId={termId}
						active={tab === "map"}
					/>
				) : (
					<ContextRequired scope="program-term" />
				)}
			</StepPanel>

			{footer}
		</div>
	);
}
