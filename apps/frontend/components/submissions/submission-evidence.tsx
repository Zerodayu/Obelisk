"use client";

import { useCallback, useEffect, useState } from "react";

import { FormLayoutView } from "@/components/forms/form-layout";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/lib/api-client";
import { genericFiledLayout } from "@/lib/forms/layouts/generic";

import type { SubmissionJustificationRecord } from "./submission-justification";

export interface SubmissionEvidenceRecord {
	code: string;
	classSectionId: string | null;
	formData: Record<string, unknown>;
	justification: SubmissionJustificationRecord | null;
	classSection: {
		id: string;
		sectionCode: string;
		course: { code: string; title: string };
		term: { schoolYear: string; semester: string };
	} | null;
	capture: {
		attainmentRows: number;
		students: number;
		belowThresholdRows: number;
		atRiskStudents: number;
		computationRunId: string | null;
		runAt: string | null;
	} | null;
	studentsCovered: { id: string; name: string; studentNumber: string }[] | null;
}

export function SubmissionEvidence({ submissionId }: { submissionId: string }) {
	const [evidence, setEvidence] = useState<SubmissionEvidenceRecord | null>(
		null,
	);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(false);

	const load = useCallback(async () => {
		setLoading(true);
		try {
			setEvidence(
				await api.get<SubmissionEvidenceRecord>(
					`/forms/${submissionId}/evidence`,
				),
			);
			setError(false);
		} catch {
			setError(true);
		} finally {
			setLoading(false);
		}
	}, [submissionId]);

	useEffect(() => {
		void load();
	}, [load]);

	// NOTE: same strict renderer as the manual forms; raw ids never enter the view.
	const filedData = { ...(evidence?.formData ?? {}) };
	// NOTE: action_taken stores student UUIDs — show resolved names, never raw ids.
	delete filedData.studentIds;
	delete filedData.studentsCovered;
	const view: Record<string, unknown> = {
		...(evidence?.classSection
			? {
					"Class section": `${evidence.classSection.course.code} · Section ${evidence.classSection.sectionCode}`,
					Course: evidence.classSection.course.title,
					"Academic year": `${evidence.classSection.term.schoolYear} ${evidence.classSection.term.semester}`,
				}
			: {}),
		...(evidence?.capture
			? {
					"Attainment rows": evidence.capture.attainmentRows,
					Students: evidence.capture.students,
					"Below 70% rows": evidence.capture.belowThresholdRows,
					"At-risk students": evidence.capture.atRiskStudents,
					"Latest computation": evidence.capture.runAt ?? "",
				}
			: {}),
		...(evidence?.studentsCovered?.length
			? {
					"Students covered": evidence.studentsCovered.map(
						(s) => `${s.name} (${s.studentNumber})`,
					),
				}
			: {}),
		...filedData,
	};

	return (
		<section className="bg-card space-y-4 rounded-xl border p-5 shadow-sm sm:p-6">
			<h3 className="text-base font-semibold">Evidence</h3>
			{loading && !evidence ? (
				<div className="text-muted-foreground flex items-center gap-2 text-sm">
					<Spinner className="size-4" /> Loading evidence…
				</div>
			) : error || !evidence ? (
				<p className="text-muted-foreground text-sm">
					Evidence could not be loaded for this submission.
				</p>
			) : (
				<FormLayoutView
					data={view}
					layout={genericFiledLayout("Evidence", view)}
					strict
				/>
			)}
		</section>
	);
}
