"use client";

import { useAtomValue } from "jotai";
import { useSearchParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useState } from "react";

import { SubmissionEvidence } from "@/components/submissions/submission-evidence";
import { SubmissionJustification } from "@/components/submissions/submission-justification";
import { SubmissionRelatedData } from "@/components/submissions/submission-related-data";
import { Spinner } from "@/components/ui/spinner";
import { applyDerivedFields } from "@/lib/forms/coverage";
import { layoutForCode } from "@/lib/forms/layouts";
import { genericFiledLayout } from "@/lib/forms/layouts/generic";
import {
	programsAtom,
	selectedClassSectionAtom,
	selectedClassSectionIdAtom,
	selectedProgramIdAtom,
	selectedTermIdAtom,
	termsAtom,
} from "@/lib/store/atoms/academic";
import type { FormSubmissionRecord } from "@/lib/store/atoms/forms";
import { userAtom } from "@/lib/store/atoms/user";
import { getFiledFormAction } from "@/server/actions/forms";

import { FormIdentity } from "./form-identity";
import { FormLayoutView } from "./form-layout";
import { FormWorkflow } from "./form-workflow";
import { RoleFrequencyBanner } from "./role-frequency-banner";

/**
 * The document shell every form page renders. In edit mode it adds the manual's
 * program-identification block above the screen's own body; with
 * `?submission=<id>` it swaps the body for that filed record, read-only, so the
 * approval view lives on the form's own route instead of a separate screen.
 */
export function FormDocument({
	title,
	code,
	pdcaStage: _pdcaStage,
	description,
	details,
	children,
}: {
	title: string;
	code: string;
	pdcaStage: string;
	description?: string;
	details?: string;
	children?: React.ReactNode;
}) {
	const submissionId = useSearchParams().get("submission");
	// NOTE: a registered layout carries the manual's title; the page's own
	// `title` is the fallback for codes that have no layout yet.
	const heading = layoutForCode(code)?.title ?? title;
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const classSectionId = useAtomValue(selectedClassSectionIdAtom);

	if (submissionId) {
		// NOTE: keying by filing id resets its local state when a different
		// submission is opened on the same route.
		return (
			<Fragment key={submissionId}>
				<FiledSubmission
					code={code}
					fallbackTitle={heading}
					id={submissionId}
				/>
			</Fragment>
		);
	}

	return (
		<div className="mx-auto w-full max-w-5xl space-y-6 px-6 py-6">
			<DocumentHeader
				description={description}
				details={details}
				title={heading}
			/>
			<RoleFrequencyBanner code={code} />
			<EditIdentity />
			{/* NOTE: keying on the picked context remounts the form body on a
			 * context change, so no draft from another program/term/section
			 * stays active. Unsaved edits are intentionally dropped. */}
			<Fragment key={`${programId}|${termId}|${classSectionId}`}>
				{children}
			</Fragment>
		</div>
	);
}

function DocumentHeader({
	title,
	description,
	details,
}: {
	title: string;
	description?: string;
	details?: string;
}) {
	return (
		<div className="space-y-1">
			<h2 className="text-foreground text-2xl font-semibold tracking-tight">
				{title}
			</h2>
			{description ? (
				<p className="text-muted-foreground text-sm">{description}</p>
			) : null}
			{details ? (
				<p className="text-muted-foreground text-sm">{details}</p>
			) : null}
		</div>
	);
}

/** Program / year / section / preparer on the edit screen, from the workflow picker. */
function EditIdentity() {
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const section = useAtomValue(selectedClassSectionAtom);
	const programs = useAtomValue(programsAtom);
	const terms = useAtomValue(termsAtom);
	const user = useAtomValue(userAtom);

	const program = programs.find((item) => item.id === programId);
	const term = terms.find((item) => item.id === termId);

	return (
		<FormIdentity
			preparedBy={user?.name}
			program={program ? `${program.code} — ${program.name}` : undefined}
			term={term ? `${term.schoolYear} · ${term.semester}` : undefined}
			section={
				section ? `${section.course.code} — ${section.sectionCode}` : undefined
			}
		/>
	);
}

/** A filed record rendered read-only on the form's own route. */
function FiledSubmission({
	id,
	code,
	fallbackTitle,
}: {
	id: string;
	code: string;
	fallbackTitle: string;
}) {
	const [submission, setSubmission] = useState<FormSubmissionRecord | null>(
		null,
	);
	const [failed, setFailed] = useState(false);

	const load = useCallback(async () => {
		try {
			const result = await getFiledFormAction(id, code);
			if (!result.ok) throw new Error(result.error);
			setSubmission(result.data);
		} catch {
			setFailed(true);
		}
	}, [code, id]);

	useEffect(() => {
		void load();
	}, [load]);

	if (failed) {
		return (
			<div className="px-4 lg:px-6">
				<p className="text-muted-foreground text-sm">
					This submission is not available to your role.
				</p>
			</div>
		);
	}

	if (!submission) {
		return (
			<div className="text-muted-foreground flex items-center gap-2 px-4 text-sm lg:px-6">
				<Spinner className="size-4" /> Loading submission…
			</div>
		);
	}

	const layout = layoutForCode(submission.formType?.code ?? code);
	const title = layout?.title ?? submission.formType?.name ?? fallbackTitle;

	// NOTE: action_taken stores student UUIDs — show resolved names, never raw ids.
	const filedData = { ...(submission.formData ?? {}) } as Record<
		string,
		unknown
	>;
	delete filedData.studentIds;
	const coveredRaw = filedData.studentsCovered;
	delete filedData.studentsCovered;
	const coveredNames = Array.isArray(coveredRaw)
		? (coveredRaw as { name: string; studentNumber: string }[]).map(
				(s) => `${s.name} (${s.studentNumber})`,
			)
		: [];
	const genericData = coveredNames.length
		? { ...filedData, "Students covered": coveredNames }
		: filedData;

	// NOTE: filed view is full-width; the edit view above stays capped
	return (
		<div className="w-full space-y-6 px-6 py-6">
			<h2 className="text-foreground text-2xl font-semibold tracking-tight">
				{title}
			</h2>
			<FormWorkflow
				approvalSummary={layout?.approval}
				layout="filed"
				onChanged={load}
				submissionId={submission.id}
			/>
			{layout ? (
				<FormLayoutView
					data={applyDerivedFields(code, submission.formData)}
					layout={layout}
					strict
				/>
			) : (
				<>
					<FormLayoutView
						data={genericData}
						layout={genericFiledLayout(title, genericData)}
						strict
					/>
					<SubmissionRelatedData
						formCode={submission.formType?.code ?? code}
						submissionId={submission.id}
					/>
					<SubmissionEvidence submissionId={submission.id} />
					<SubmissionJustification submissionId={submission.id} />
				</>
			)}
		</div>
	);
}
