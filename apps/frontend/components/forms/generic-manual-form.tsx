"use client";

import { useAtomValue } from "jotai";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { ContextRequired } from "@/components/forms/context-required";
import { FormLayoutEditor } from "@/components/forms/form-layout-editor";
import { SubmissionStatusCard } from "@/components/forms/submission-status-card";
import { Badge } from "@/components/reui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast, toastError } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { applyDerivedFields } from "@/lib/forms/coverage";
import { layoutForCode } from "@/lib/forms/layouts";
import { genericEditableLayout } from "@/lib/forms/layouts/generic";
import {
	editableSubmission,
	submissionsFor,
} from "@/lib/forms/submission-picker";
import {
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import {
	FORM_STATUS_LABELS,
	FORM_STATUS_TONES,
	type FormSubmissionRecord,
} from "@/lib/store/atoms/forms";
import {
	getFiledFormAction,
	initGenericFormAction,
	saveGenericFormAction,
} from "@/server/actions/forms";

/** Shared editor for catalog forms that do not have a bespoke computed screen. */
export function GenericManualForm({ code }: { code: string }) {
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const pathname = usePathname();
	const layout = layoutForCode(code);
	const [submissions, setSubmissions] = useState<FormSubmissionRecord[]>([]);
	const [submission, setSubmission] = useState<FormSubmissionRecord | null>(
		null,
	);
	const [data, setData] = useState<unknown>({});
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);
	// NOTE: a newer load (context switch or workflow change) wins over a slow one.
	const requestRef = useRef(0);

	// NOTE: loads every submission for this context, not just the editable one,
	// so filed ones stay visible on the form's own screen.
	const load = useCallback(async () => {
		const token = ++requestRef.current;
		if (!termId) return;
		setLoading(true);
		try {
			const rows = await api.get<FormSubmissionRecord[]>("/forms", {
				query: { scope: "mine" },
			});
			if (token !== requestRef.current) return;
			const matched = submissionsFor(rows, {
				code,
				programId: programId || null,
				termId,
			});
			setSubmissions(matched);
			const draft = editableSubmission(matched);
			if (!draft) {
				// NOTE: nothing editable (filed or submitted) — release the editor.
				setSubmission(null);
				setData({});
				return;
			}
			// NOTE: the shared hydration seeds carried values on load.
			const result = await getFiledFormAction(draft.id, code);
			if (token !== requestRef.current || !result.ok) return;
			setSubmission(result.data);
			setData(result.data.formData ?? {});
		} catch {
			if (token === requestRef.current) {
				setSubmission(null);
				setSubmissions([]);
			}
		} finally {
			if (token === requestRef.current) setLoading(false);
		}
	}, [code, programId, termId]);

	useEffect(() => {
		void load();
		return () => {
			// NOTE: cancel any in-flight load for the old program/term.
			requestRef.current++;
		};
	}, [load]);

	const edit = useCallback(
		async (row: FormSubmissionRecord) => {
			// NOTE: cancels any in-flight list load so it cannot overwrite this pick.
			requestRef.current++;
			setLoading(true);
			try {
				const result = await getFiledFormAction(row.id, code);
				if (!result.ok) throw new Error(result.error);
				setSubmission(result.data);
				setData(result.data.formData ?? {});
			} catch (error) {
				toastError({
					title: "Could not open submission",
					description: error instanceof Error ? error.message : undefined,
					scope: `forms:open:${code}`,
				});
			} finally {
				setLoading(false);
			}
		},
		[code],
	);

	const start = useCallback(async () => {
		// NOTE: a second click must not fire a second init.
		if (loading || !termId) return;
		requestRef.current++;
		setLoading(true);
		try {
			const result = await initGenericFormAction(code, {
				programId: programId || undefined,
				termId,
				formData: {},
			});
			if (!result.ok) throw new Error(result.error);
			const record = await getFiledFormAction(result.data.id, code);
			if (!record.ok) throw new Error(record.error);
			setSubmission(record.data);
			setData(record.data.formData ?? {});
			setSubmissions((current) => [
				record.data,
				...current.filter((row) => row.id !== record.data.id),
			]);
			toast.create({ title: "Form started", type: "success" });
		} catch (error) {
			toastError({
				title: "Could not start form",
				description: error instanceof Error ? error.message : undefined,
				scope: `forms:init:${code}`,
			});
		} finally {
			setLoading(false);
		}
	}, [code, loading, programId, termId]);

	const save = useCallback(async () => {
		if (!submission) return;
		setSaving(true);
		try {
			const result = await saveGenericFormAction(submission.id, data);
			if (!result.ok) throw new Error(result.error);
			setSubmission((current) =>
				current ? { ...current, formData: result.data.formData } : current,
			);
			// NOTE: keeps the list row's date current after a save.
			setSubmissions((current) =>
				current.map((row) =>
					row.id === submission.id
						? {
								...row,
								formData: result.data.formData,
								updatedAt: new Date().toISOString(),
							}
						: row,
				),
			);
			toast.create({ title: "Draft saved", type: "success" });
		} catch (error) {
			toastError({
				title: "Could not save form",
				description: error instanceof Error ? error.message : undefined,
				scope: `forms:save:${code}`,
			});
		} finally {
			setSaving(false);
		}
	}, [code, data, submission]);

	if (!layout) return null;
	const editableLayout = genericEditableLayout(layout);
	// NOTE: coverage checks derive live from this form's own editable rows.
	const editorData = applyDerivedFields(code, data);
	if (!programId || !termId) return <ContextRequired scope="program-term" />;

	const editable =
		submission?.status === "draft" || submission?.status === "returned";
	// NOTE: catalog forms are one per program/term, so the newest filed row is
	// the form's status; there is no "add another" action.
	const latest = submissions[0] ?? null;

	return (
		<div className="space-y-4">
			<SubmissionStatusCard
				onChanged={() => void load()}
				submissionId={submission?.id ?? latest?.id}
			/>
			{loading ? (
				<div className="flex items-center gap-2 p-4 text-sm">
					<Spinner /> Loading submissions…
				</div>
			) : submission ? (
				<FormLayoutEditor
					data={editorData}
					editable={editable}
					includeReviewStep
					layout={editableLayout}
					onChange={setData}
					reviewStepContent={
						<SubmissionStatusCard
							mode="full"
							onChanged={() => void load()}
							submissionId={submission.id}
						/>
					}
					wizardFooter={
						editable ? (
							<Button disabled={saving} onClick={save} type="button">
								{saving ? "Saving…" : "Save draft"}
							</Button>
						) : undefined
					}
				/>
			) : latest ? (
				<div className="bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-6">
					<div className="space-y-1">
						<div className="flex flex-wrap items-center gap-2">
							<Badge variant={FORM_STATUS_TONES[latest.status]}>
								{FORM_STATUS_LABELS[latest.status]}
							</Badge>
							<p className="text-sm">
								This form is already{" "}
								{FORM_STATUS_LABELS[latest.status].toLowerCase()} for the
								selected program and term.
							</p>
						</div>
						<p className="text-muted-foreground text-xs">
							Submitted {formatDate(latest.submittedAt ?? latest.updatedAt)} —
							approval progress is shown above.
						</p>
					</div>
					<Link
						className={buttonVariants({ size: "sm", variant: "outline" })}
						href={`${pathname}?submission=${latest.id}`}
					>
						Open submission
					</Link>
				</div>
			) : (
				<div className="bg-card space-y-3 rounded-xl border p-6 text-center">
					<p className="text-muted-foreground text-sm">
						Start a draft to fill in this form.
					</p>
					<Button disabled={loading} onClick={start} type="button">
						Start form
					</Button>
				</div>
			)}
			{submissions.length > 1 ? (
				<SubmissionList onEdit={edit} pathname={pathname} rows={submissions} />
			) : null}
		</div>
	);
}

function SubmissionList({
	rows,
	pathname,
	onEdit,
}: {
	rows: FormSubmissionRecord[];
	pathname: string;
	onEdit: (row: FormSubmissionRecord) => void;
}) {
	return (
		<div className="bg-card overflow-hidden rounded-xl border">
			<div className="flex items-center justify-between border-b px-4 py-3">
				<h3 className="text-sm font-semibold">Submissions</h3>
				<span className="text-muted-foreground text-xs">
					{rows.length} total
				</span>
			</div>
			<ul className="divide-y">
				{rows.map((row) => {
					const editable = row.status === "draft" || row.status === "returned";
					return (
						<li
							className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm"
							key={row.id}
						>
							<Badge variant={FORM_STATUS_TONES[row.status]}>
								{FORM_STATUS_LABELS[row.status]}
							</Badge>
							<span className="text-muted-foreground text-xs">
								{row.status === "draft" ? "Updated" : "Submitted"}{" "}
								{formatDate(row.submittedAt ?? row.updatedAt)}
							</span>
							<div className="ml-auto">
								{editable ? (
									<Button
										onClick={() => onEdit(row)}
										size="sm"
										type="button"
										variant="outline"
									>
										Edit
									</Button>
								) : (
									<Link
										className={buttonVariants({
											size: "sm",
											variant: "outline",
										})}
										href={`${pathname}?submission=${row.id}`}
									>
										Open
									</Link>
								)}
							</div>
						</li>
					);
				})}
			</ul>
		</div>
	);
}

function formatDate(value?: string | null): string {
	if (!value) return "—";
	return new Date(value).toLocaleDateString(undefined, {
		day: "numeric",
		month: "short",
		year: "numeric",
	});
}
