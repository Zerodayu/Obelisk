import { ScoreBandBars } from "@/components/charts/attainment-charts";
import { AtRiskBars } from "@/components/charts/governance-charts";
import { ClassRecordUpload } from "@/components/forms/class-record-upload";
import { CloRawDataWorkflow } from "@/components/forms/clo-raw-data-workflow";
import { FormPlaceholder } from "@/components/forms/form-placeholder";
import { SectionOnly } from "@/components/forms/section-only";
import { UploadHistoryCollapsible } from "@/components/forms/upload-history-collapsible";
import { UploadHistoryTable } from "@/components/forms/upload-history-table";
import {
	Frame,
	FrameDescription,
	FrameHeader,
	FramePanel,
	FrameTitle,
} from "@/components/reui/frame";
import { CLASS_RECORD_SCREEN_ROLES, screenRoles } from "@/lib/role-access";
import { requireRole } from "@/server/auth";

/**
 * `/forms/clo-raw-data` — primary data-capture form. Faculty author
 * per-student CLO scores (or import a class-record sheet); edit mode stays
 * restricted to capture roles, while approvers may open a filed submission.
 * The backend enforces per-user class-section scope on every `/ingest/*` call.
 */
export default async function CloRawDataPage({
	searchParams,
}: {
	searchParams: Promise<{ submission?: string }>;
}) {
	const { submission } = await searchParams;
	await requireRole(
		submission ? screenRoles("clo_raw_data") : CLASS_RECORD_SCREEN_ROLES,
	);

	return (
		<FormPlaceholder
			title="Per-Student CLO Raw Data Sheet"
			code="clo_raw_data"
			pdcaStage="DO"
			description="Enter or import per-student scores for your class section. At-risk flags are computed server-side (any CLO < 70%)."
		>
			{/* Filed approvals replace this body through the shared document shell. */}
			<CloRawDataWorkflow />
			<ClassRecordUpload />
			<SectionOnly>
				<UploadHistoryCollapsible>
					<UploadHistoryTable />
					<div className="grid gap-4 sm:grid-cols-2">
						<Frame className="w-full">
							<FrameHeader>
								<FrameTitle>Class score bands</FrameTitle>
								<FrameDescription>
									Distribution across the 4-tier rubric. Empty until an endpoint
									aggregates student scores into bands.
								</FrameDescription>
							</FrameHeader>
							<FramePanel>
								<div className="h-72">
									<ScoreBandBars />
								</div>
							</FramePanel>
						</Frame>
						<Frame className="w-full">
							<FrameHeader>
								<FrameTitle>At-risk watchlist</FrameTitle>
								<FrameDescription>
									Any CLO score below 70% auto-flags a student
									(server-computed).
								</FrameDescription>
							</FrameHeader>
							<FramePanel>
								<div className="min-h-72">
									<AtRiskBars />
								</div>
							</FramePanel>
						</Frame>
					</div>
				</UploadHistoryCollapsible>
			</SectionOnly>
		</FormPlaceholder>
	);
}
