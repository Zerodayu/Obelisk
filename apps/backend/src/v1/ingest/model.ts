import { t } from "elysia";

export const UploadClassRecordSchema = t.Object({
	file: t.File({ description: "Class-record .xlsx workbook" }),
	classSectionId: t.String({
		description: "ID of the ClassSection to associate attainments with",
	}),
});

export type UploadClassRecord = typeof UploadClassRecordSchema.static;

export const ListAttainmentsSchema = t.Object({
	classSectionId: t.String({
		description: "ClassSection whose roster rows to list",
	}),
	computationRunId: t.Optional(
		t.String({
			description: "Specific ComputationRun (defaults to the section's latest)",
		}),
	),
});

export type ListAttainments = typeof ListAttainmentsSchema.static;

/** `GET /ingest/computation-runs` — optional section narrows the run volume. */
export const ComputationRunsQuerySchema = t.Object({
	classSectionId: t.Optional(t.String()),
});

export const UpdateAttainmentsSchema = t.Object({
	classSectionId: t.String({
		description: "ClassSection owning the attainment rows",
	}),
	updates: t.Array(
		t.Object({
			attainmentId: t.String({
				description: "CloAttainment row id to edit",
			}),
			directScorePct: t.Number({
				description: "New direct CLO score, 0–100 scale",
				minimum: 0,
				maximum: 100,
			}),
		}),
		{
			minItems: 1,
			description: "Per-student CLO score edits",
		},
	),
});

export type UpdateAttainments = typeof UpdateAttainmentsSchema.static;

export const ReimportScoresSchema = t.Object({
	file: t.File({
		description:
			"Wide-format roster CSV/TSV (header: student_name, student_id?, CLO1, CLO2, …)",
	}),
	classSectionId: t.String({
		description: "ClassSection to re-import scores into",
	}),
	computationRunId: t.Optional(
		t.String({
			description: "Specific ComputationRun (defaults to the section's latest)",
		}),
	),
});

export type ReimportScores = typeof ReimportScoresSchema.static;

/** `POST /ingest/upload/:jobId/save` and `:jobId/discard` body. */
export const SaveIngestSchema = t.Object({
	classSectionId: t.String({
		description: "ClassSection the upload job is bound to",
	}),
});

export type SaveIngest = typeof SaveIngestSchema.static;

/** `GET /ingest/clo-raw-data/submission` query. */
export const CloRawDataSubmissionSchema = t.Object({
	classSectionId: t.String({
		description: "ClassSection whose clo_raw_data submission to look up",
	}),
});

export type CloRawDataSubmission = typeof CloRawDataSubmissionSchema.static;

/** `POST /ingest/clo-raw-data/init` body. */
export const InitCloRawDataSchema = t.Object({
	classSectionId: t.String({
		description: "ClassSection to bind the submission draft to",
	}),
});

export type InitCloRawData = typeof InitCloRawDataSchema.static;

/** `POST /ingest/auto-preview` body (no classSectionId required). */
export const AutoPreviewSchema = t.Object({
	file: t.File({ description: "Class-record .xlsx workbook" }),
});

export type AutoPreviewInput = typeof AutoPreviewSchema.static;
