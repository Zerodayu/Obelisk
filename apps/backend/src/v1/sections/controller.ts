import { PythonServerError } from "@lib/ingest/ingest-client";
import {
	assertCanCaptureClassRecords,
	RoleAccessForbiddenError,
} from "@lib/role-access";
import { assertClassSectionInScope, unitScopeOf } from "@lib/unit-scope";
import { authPlugin } from "@v1/auth/controller";
import { Elysia } from "elysia";

import {
	ClassSectionNotFoundError,
	generateClassRecordTemplate,
} from "./service";

const XLSX_CONTENT_TYPE =
	"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** The authenticated caller's role (better-auth additional field). */
function callerRole(user: unknown): string {
	return (user as { role?: string } | undefined)?.role ?? "user";
}

/** The authenticated caller's display name (fallback template instructor). */
function callerName(user: unknown): string {
	return (user as { name?: string } | undefined)?.name ?? "";
}

export const sectionsPlugin = new Elysia({
	prefix: "/sections",
	name: "sections",
	tags: ["Sections"],
})
	.use(authPlugin)
	.onError(({ error, status }) => {
		if (error instanceof RoleAccessForbiddenError) {
			return status(403, { error: error.message });
		}
		if (error instanceof ClassSectionNotFoundError) {
			return status(404, { error: error.message });
		}
		if (error instanceof PythonServerError) {
			return status(502, { error: error.message });
		}
	})
	.get(
		"/:id/class-record-template",
		async ({ params, user }) => {
			// NOTE: role gate + unit scope before any read — same as /ingest.
			assertCanCaptureClassRecords(callerRole(user));
			await assertClassSectionInScope(unitScopeOf(user), params.id);

			const template = await generateClassRecordTemplate(
				params.id,
				callerName(user),
			);

			return new Response(template.body, {
				status: 200,
				headers: {
					"Content-Type": template.contentType || XLSX_CONTENT_TYPE,
					...(template.contentDisposition
						? { "Content-Disposition": template.contentDisposition }
						: {}),
				},
			});
		},
		{
			auth: true,
			detail: {
				summary: "Download pre-configured F01 class-record template (.xlsx)",
				description:
					"Queries Prisma F01 data (Course, Term, Program, assigned Faculty, governed Clo[] + CloToPloMap[]) and streams python-server POST /etl/generate-template output. No student PII.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Binary .xlsx class-record workbook" },
					401: { description: "Unauthorized" },
					403: { description: "Caller's role may not capture class records" },
					404: { description: "ClassSection not found" },
					502: { description: "python-server template generation failed" },
				},
			},
		},
	);
