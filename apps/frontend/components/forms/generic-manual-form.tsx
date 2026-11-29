"use client";

import { useAtomValue } from "jotai";
import { useCallback, useEffect, useState } from "react";

import { ContextRequired } from "@/components/forms/context-required";
import { FormLayoutEditor } from "@/components/forms/form-layout-editor";
import { SubmissionStatusCard } from "@/components/forms/submission-status-card";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast, toastError } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { layoutForCode } from "@/lib/forms/layouts";
import { genericEditableLayout } from "@/lib/forms/layouts/generic";
import {
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import type { FormSubmissionRecord } from "@/lib/store/atoms/forms";
import {
	initGenericFormAction,
	saveGenericFormAction,
} from "@/server/actions/forms";

/** Shared editor for catalog forms that do not have a bespoke computed screen. */
export function GenericManualForm({ code }: { code: string }) {
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const layout = layoutForCode(code);
	const [submission, setSubmission] = useState<FormSubmissionRecord | null>(
		null,
	);
	const [data, setData] = useState<unknown>({});
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);

	useEffect(() => {
		if (!termId) return;
		let active = true;
		setLoading(true);
		setSubmission(null);
		setData({});
		api
			.get<FormSubmissionRecord[]>("/forms", {
				query: { scope: "mine" },
			})
			.then((rows) => {
				if (!active) return;
				const draft = rows.find(
					(row) =>
						row.formType?.code === code &&
						row.programId === (programId || null) &&
						row.termId === termId &&
						(row.status === "draft" || row.status === "returned"),
				);
				if (draft) {
					setSubmission(draft);
					setData(draft.formData ?? {});
				}
			})
			.catch(() => {
				if (active) setSubmission(null);
			})
			.finally(() => {
				if (active) setLoading(false);
			});
		return () => {
			active = false;
		};
	}, [code, programId, termId]);

	const start = useCallback(async () => {
		setLoading(true);
		try {
			const result = await initGenericFormAction(code, {
				programId: programId || undefined,
				termId,
				formData: {},
			});
			if (!result.ok) throw new Error(result.error);
			const record = await api.get<FormSubmissionRecord>(
				`/forms/${result.data.id}`,
			);
			setSubmission(record);
			setData(record.formData ?? {});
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
	}, [code, programId, termId]);

	const save = useCallback(async () => {
		if (!submission) return;
		setSaving(true);
		try {
			const result = await saveGenericFormAction(submission.id, data);
			if (!result.ok) throw new Error(result.error);
			setSubmission((current) =>
				current ? { ...current, formData: result.data.formData } : current,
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
	if (!programId || !termId) return <ContextRequired scope="program-term" />;

	const editable =
		submission?.status === "draft" || submission?.status === "returned";

	return (
		<div className="space-y-4">
			<SubmissionStatusCard submissionId={submission?.id} />
			{loading ? (
				<div className="flex items-center gap-2 p-4 text-sm">
					<Spinner /> Loading draft…
				</div>
			) : submission ? (
				<>
					<FormLayoutEditor
						data={data}
						editable={editable}
						layout={editableLayout}
						onChange={setData}
					/>
					<div className="flex justify-end gap-2">
						{editable ? (
							<Button disabled={saving} onClick={save} type="button">
								{saving ? "Saving…" : "Save draft"}
							</Button>
						) : (
							<Button
								onClick={() => {
									setSubmission(null);
									setData({});
								}}
								type="button"
								variant="outline"
							>
								New form
							</Button>
						)}
					</div>
				</>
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
		</div>
	);
}
