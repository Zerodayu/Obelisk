import {
	CloAttainmentBars,
	CloAttainmentRateBars,
} from "@/components/charts/attainment-charts";
import {
	AtRiskBars,
	FormStatusDonut,
	StudentsAtRiskDonut,
} from "@/components/charts/governance-charts";
import {
	ComputationRunBars,
	UploadStatusDonut,
} from "@/components/charts/ingest-charts";
import { SectionKpiSummaryStrip } from "@/components/dashboard/kpi-summary-strip";
import {
	Frame,
	FrameDescription,
	FrameHeader,
	FramePanel,
	FrameTitle,
} from "@/components/reui/frame";

/**
 * Faculty dashboard — scoped to the faculty member's own class sections and
 * courses for the active term (backend `faculty` role). Charts read the shared
 * store atoms (`lib/store/atoms/*`) and render an empty state until the
 * backend has submissions to show.
 */
export function FacultyDashboard() {
	return (
		<section className="space-y-6">
			<SectionKpiSummaryStrip />
			<div className="grid gap-4 sm:grid-cols-2">
				<Frame className="w-full">
					<FrameHeader>
						<FrameTitle>Composite Mean Attainment per CLO (%)</FrameTitle>
						<FrameDescription>
							Direct × 70% + Indirect × 30% class average against the 70% floor.
						</FrameDescription>
					</FrameHeader>
					<FramePanel>
						<div className="h-72">
							<CloAttainmentBars />
						</div>
					</FramePanel>
				</Frame>
				<Frame className="w-full">
					<FrameHeader>
						<FrameTitle>CLO Attainment Rate per CLO (% Passing)</FrameTitle>
						<FrameDescription>
							Share of assessed students meeting the ≥70% target per CLO.
						</FrameDescription>
					</FrameHeader>
					<FramePanel>
						<div className="h-72">
							<CloAttainmentRateBars />
						</div>
					</FramePanel>
				</Frame>
				<Frame className="w-full">
					<FrameHeader>
						<FrameTitle>At-risk watchlist</FrameTitle>
						<FrameDescription>
							Any student with a CLO score below 70% is auto-flagged.
						</FrameDescription>
					</FrameHeader>
					<FramePanel>
						<div className="min-h-72">
							<AtRiskBars />
						</div>
					</FramePanel>
				</Frame>
				<Frame className="w-full">
					<FrameHeader>
						<FrameTitle>Students at risk</FrameTitle>
						<FrameDescription>
							Total students vs those with a CLO below 70%.
						</FrameDescription>
					</FrameHeader>
					<FramePanel>
						<div className="h-72">
							<StudentsAtRiskDonut />
						</div>
					</FramePanel>
				</Frame>
				<Frame className="w-full">
					<FrameHeader>
						<FrameTitle>Course assessment report drafts</FrameTitle>
						<FrameDescription>
							Your submissions by status, this term.
						</FrameDescription>
					</FrameHeader>
					<FramePanel>
						<div className="h-72">
							<FormStatusDonut />
						</div>
					</FramePanel>
				</Frame>
				<Frame className="w-full">
					<FrameHeader>
						<FrameTitle>Class-record upload status</FrameTitle>
						<FrameDescription>
							Queued / completed / failed upload attempts.
						</FrameDescription>
					</FrameHeader>
					<FramePanel>
						<div className="h-72">
							<UploadStatusDonut />
						</div>
					</FramePanel>
				</Frame>
				<Frame className="w-full">
					<FrameHeader>
						<FrameTitle>Attainment computation runs</FrameTitle>
						<FrameDescription>
							70/30 computation runs per term.
						</FrameDescription>
					</FrameHeader>
					<FramePanel>
						<div className="h-72">
							<ComputationRunBars />
						</div>
					</FramePanel>
				</Frame>
			</div>
		</section>
	);
}
