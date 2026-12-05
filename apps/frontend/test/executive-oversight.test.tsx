// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { describe, expect, it } from "bun:test";

import { createListCollection } from "@ark-ui/react";
import { renderToStaticMarkup } from "react-dom/server";

import { AqauDashboard } from "@/app/(app)/dashboard/aqau-dashboard";
import { DeanDashboard } from "@/app/(app)/dashboard/dean-dashboard";
import { VpaaDashboard } from "@/app/(app)/dashboard/vpaa-dashboard";
import { ExecutiveKpiStrip } from "@/components/dashboard/executive-kpi-strip";
import {
	CompactStatusPill,
	statusPillSpec,
	TruncatedCellText,
} from "@/components/forms/table-cell-helpers";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	computeExecutiveStripFromAtoms,
	computeExecutiveStripFromCtl,
	computeExecutiveStripFromReview,
} from "@/lib/dashboard/executive-kpis";

describe("executive KPI strip computations", () => {
	it("computes compliance, attainment benchmark, CQI loop status, and 0 Active clear alert state", () => {
		const metrics = computeExecutiveStripFromReview({
			programReviews: [
				{
					programCode: "BSIT",
					overallPloAttainmentPct: 78.5,
					ctlSubmitted: true,
					aparComplete: true,
					systemicGapReported: false,
				},
				{
					programCode: "BSCS",
					overallPloAttainmentPct: 72.0,
					ctlSubmitted: true,
					aparComplete: true,
					systemicGapReported: false,
				},
			],
			cqiCompletions: [{ totalPlanned: 10, completed: 8 }],
			sectionD: { capaPlans: [] },
		});

		expect(metrics.compliance.value).toBe("2 / 2 Programs Filed");
		expect(metrics.compliance.tone).toBe("ok");
		expect(metrics.attainment.value).toBe("75.3%");
		expect(metrics.attainment.tone).toBe("ok");
		expect(metrics.cqiLoops.value).toBe("8 Closed / 2 Open");
		expect(metrics.cqiLoops.tone).toBe("ok");
		expect(metrics.escalations.value).toBe("0 Active");
		expect(metrics.escalations.tone).toBe("ok");
	});

	it("flags missing filings, below-floor attainment, and active CAPA escalations", () => {
		const metrics = computeExecutiveStripFromAtoms({
			programsCount: 3,
			submissions: [
				{
					id: "s1",
					status: "submitted",
					programId: "p1",
					formType: {
						code: "annual_program_report",
						name: "APAR",
						sequenceNo: 1,
					},
				},
				{
					id: "s2",
					status: "submitted",
					programId: "p2",
					formType: { code: "capa_plan", name: "CAPA", sequenceNo: 2 },
				},
			] as never,
			ploAttainments: [
				{
					ploCode: "PLO1",
					description: "A",
					attainedPct: 62,
					targetAttainmentPct: 70,
					studentsBelowTargetCount: 4,
				},
			],
			cqiActions: [{ rootCause: "Curriculum", planned: 4, completed: 2 }],
			loopStatuses: [
				{ status: "CLOSED", count: 1 },
				{ status: "OPEN — Not Implemented", count: 2 },
			],
		});

		expect(metrics.compliance.value).toBe("1 / 3 Programs Filed");
		expect(metrics.compliance.tone).toBe("warn");
		expect(metrics.attainment.tone).toBe("danger");
		expect(metrics.cqiLoops.tone).toBe("danger");
		expect(metrics.escalations.value).toBe("1 Active");
		expect(metrics.escalations.tone).toBe("danger");
	});

	it("computes CTL executive strip metrics cleanly", () => {
		const metrics = computeExecutiveStripFromCtl({
			formSubmissionId: "sub-1",
			rows: [
				{ currentAttainmentPct: 75, loopStatus: "closed" },
				{ currentAttainmentPct: 64, loopStatus: "open_not_implemented" },
			],
		});
		expect(metrics.compliance.value).toBe("1 / 1 Program Filed");
		expect(metrics.cqiLoops.value).toBe("1 Closed / 1 Open");
		expect(metrics.escalations.value).toBe("1 Active");
		expect(metrics.escalations.tone).toBe("danger");
	});
});

describe("compact status pills and truncated drawers", () => {
	it("maps oversight status strings and risk booleans to expected badge variants", () => {
		expect(statusPillSpec("MET")).toEqual({
			label: "MET",
			variant: "success-light",
		});
		expect(statusPillSpec("NOT MET")).toEqual({
			label: "NOT MET",
			variant: "destructive-light",
		});
		expect(statusPillSpec("OVERDUE")).toEqual({
			label: "OVERDUE",
			variant: "destructive-light",
		});
		expect(statusPillSpec("open_reassess")).toEqual({
			label: "OPEN · Re-assess",
			variant: "warning-light",
		});
		expect(statusPillSpec(true, "systemicGapReported")).toEqual({
			label: "Yes · Flagged",
			variant: "destructive-light",
		});
		expect(statusPillSpec(true, "ctlSubmitted")).toEqual({
			label: "Yes",
			variant: "success-light",
		});
	});

	it("truncates long narrative text with an expand trigger and keeps role dashboards renderable", () => {
		const longHtml = renderToStaticMarkup(
			<TruncatedCellText text={"A".repeat(120)} title="Review Narrative" />,
		);
		expect(longHtml).toContain("Expand Review Narrative");
		expect(longHtml).toContain("line-clamp-1");

		const pillHtml = renderToStaticMarkup(<CompactStatusPill value="CLOSED" />);
		expect(pillHtml).toContain("CLOSED");

		const stripHtml = renderToStaticMarkup(
			<ExecutiveKpiStrip
				override={computeExecutiveStripFromReview({
					programReviews: [],
					cqiCompletions: [],
				})}
			/>,
		);
		expect(stripHtml).toContain("Submission Compliance");
		expect(stripHtml).toContain("Escalation &amp; CAPA Alerts");

		const aqauHtml = renderToStaticMarkup(<AqauDashboard />);
		const deanHtml = renderToStaticMarkup(<DeanDashboard />);
		const vpaaHtml = renderToStaticMarkup(<VpaaDashboard />);
		expect(aqauHtml).toContain("Submission Compliance");
		expect(deanHtml).toContain("Attainment Benchmark Status");
		expect(vpaaHtml).toContain("CQI Loop Status");
	});

	it("renders SelectTrigger with showClear without nested button tags", () => {
		const collection = createListCollection({
			items: [{ id: "p1", label: "BSIT" }],
			itemToValue: (i) => i.id,
			itemToString: (i) => i.label,
		});
		const html = renderToStaticMarkup(
			<Select collection={collection} value={["p1"]}>
				<SelectTrigger showClear>
					<SelectValue placeholder="Program" />
				</SelectTrigger>
				<SelectContent>
					<SelectItem item={{ id: "p1", label: "BSIT" }}>BSIT</SelectItem>
				</SelectContent>
			</Select>,
		);

		expect(html).toContain('data-slot="select-trigger"');
		expect(html).toContain('data-slot="select-clear-trigger"');
		expect(html).not.toMatch(
			/<button\b[^>]*>(?:(?!<\/button>)[\s\S])*<button\b/,
		);
	});
});
