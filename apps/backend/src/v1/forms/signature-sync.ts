export type DigitalSignatureRecord = {
	userId: string;
	name: string;
	role: string;
	signed: boolean;
	signedAt?: string;
	returned?: boolean;
	returnedAt?: string;
	returnedBy?: string;
	comment?: string | null;
};

export type SignatureActor = {
	userId: string;
	name: string;
	role: string;
};

const ROLE_SIGNATURE_ALIASES: Record<string, string[]> = {
	faculty: ["faculty", "instructor", "preparer", "preparedBy"],
	program_chair: [
		"program_chair",
		"programChair",
		"chair",
		"departmentChair",
		"programChairReviewed",
	],
	dean: ["dean", "collegeDean", "reviewedBy"],
	aqau: ["aqau", "qaDirector", "aqauDirector", "verifiedBy"],
	vpaa: ["vpaa", "avpVpaa", "vpAcademicAffairs", "endorsedBy", "approvedBy"],
	system_admin: ["system_admin", "preparer"],
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function cloneFormData(formData: unknown): Record<string, unknown> {
	return isRecord(formData) ? { ...formData } : {};
}

function readExistingName(raw: unknown): string {
	if (typeof raw === "string") return raw.trim();
	if (isRecord(raw) && typeof raw.name === "string") return raw.name.trim();
	return "";
}

function roleKeysFor(
	role: string,
	options?: { includePreparer?: boolean; isFinalStep?: boolean },
): string[] {
	const keys = new Set<string>([role]);
	for (const alias of ROLE_SIGNATURE_ALIASES[role] ?? []) {
		keys.add(alias);
	}
	if (options?.includePreparer) {
		keys.add("preparer");
		keys.add("preparedBy");
	}
	if (options?.isFinalStep) {
		keys.add("approvedBy");
	}
	return [...keys];
}

function writeSignatureEntries(
	formData: unknown,
	keys: string[],
	record: DigitalSignatureRecord,
	nowIso: string,
	overwriteExistingKeysOnly: boolean,
): Record<string, unknown> {
	const next = cloneFormData(formData);
	const digital = isRecord(next.__digitalSignatures)
		? { ...next.__digitalSignatures }
		: {};
	const signatures = isRecord(next.signatures) ? { ...next.signatures } : {};

	for (const key of keys) {
		digital[key] = { ...record };
		const existing = signatures[key];
		const hasExistingSlot = key in signatures;
		if (!overwriteExistingKeysOnly || hasExistingSlot || key === record.role) {
			const existingName = readExistingName(existing);
			signatures[key] = {
				name: record.name || existingName,
				signed: record.signed,
				signedAt: nowIso,
			};
		}
	}

	next.__digitalSignatures = digital;
	next.signatures = signatures;
	return next;
}

/**
 * Stamps the authenticated submitter's digital sign-off when a form is
 * submitted (or auto-approved for approval-free forms).
 */
export function stampPreparerSignature(
	formData: unknown,
	actor: SignatureActor,
	now: Date = new Date(),
): Record<string, unknown> {
	const nowIso = now.toISOString();
	const record: DigitalSignatureRecord = {
		userId: actor.userId,
		name: actor.name,
		role: actor.role,
		signed: true,
		signedAt: nowIso,
	};
	const keys = roleKeysFor(actor.role, { includePreparer: true });
	return writeSignatureEntries(formData, keys, record, nowIso, false);
}

/**
 * Stamps an approver's digital sign-off in `__digitalSignatures` and
 * `signatures` when their approval step is approved.
 */
export function stampApproverSignature(
	formData: unknown,
	approverRole: string,
	actor: SignatureActor,
	options?: { isFinalStep?: boolean; now?: Date },
): Record<string, unknown> {
	const nowIso = (options?.now ?? new Date()).toISOString();
	const record: DigitalSignatureRecord = {
		userId: actor.userId,
		name: actor.name,
		role: approverRole,
		signed: true,
		signedAt: nowIso,
	};
	const keys = roleKeysFor(approverRole, {
		includePreparer: false,
		isFinalStep: options?.isFinalStep,
	});
	return writeSignatureEntries(formData, keys, record, nowIso, false);
}

/**
 * Flags the returning role's signature as returned and clears prior approval
 * signatures (plus preparer sign-off so revision requires re-signing), while
 * preserving plain printed names on `signatures.*` so editable saves pass validation.
 */
export function markSignatureReturned(
	formData: unknown,
	approverRole: string,
	actor: SignatureActor,
	comment?: string | null,
	now: Date = new Date(),
): Record<string, unknown> {
	const nowIso = now.toISOString();
	const next = cloneFormData(formData);
	const digital = isRecord(next.__digitalSignatures)
		? { ...next.__digitalSignatures }
		: {};
	const signatures = isRecord(next.signatures) ? { ...next.signatures } : {};

	for (const [key, entry] of Object.entries(digital)) {
		if (isRecord(entry) && entry.signed === true) {
			digital[key] = {
				...entry,
				signed: false,
			};
		}
	}

	const returnRecord: DigitalSignatureRecord = {
		userId: actor.userId,
		name: actor.name,
		role: approverRole,
		signed: false,
		returned: true,
		returnedAt: nowIso,
		returnedBy: actor.name,
		comment: comment ?? null,
	};
	for (const key of roleKeysFor(approverRole)) {
		digital[key] = { ...returnRecord };
	}

	// Unwrap signed objects on `signatures` back to plain printed strings
	// so editable periodic/manual PATCH saves stay compatible with string schemas.
	for (const [key, val] of Object.entries(signatures)) {
		if (isRecord(val) && "name" in val) {
			signatures[key] = typeof val.name === "string" ? val.name : "";
		}
	}

	next.__digitalSignatures = digital;
	next.signatures = signatures;
	return next;
}
