import type { SignatureSlot } from "@/lib/forms/layouts";

export type DigitalSignatureStatus = {
	signed: boolean;
	returned?: boolean;
	name?: string;
	role?: string;
	signedAt?: string;
	returnedAt?: string;
	returnedBy?: string;
	comment?: string | null;
	isPreparer: boolean;
	expectedRole: string;
	roleKeys: string[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function getByPath(data: unknown, path: string | undefined): unknown {
	if (!path) return undefined;
	let current: unknown = data;
	for (const part of path.split(".")) {
		if (!isRecord(current)) return undefined;
		current = current[part];
	}
	return current;
}

/**
 * Safely extracts a printed name whether a signature field holds a plain string
 * or a digital-signature object `{ name, signed, signedAt }`.
 */
export function readSignatureName(value: unknown): string {
	if (typeof value === "string") return value;
	if (typeof value === "number" || typeof value === "boolean") {
		return String(value);
	}
	if (isRecord(value) && typeof value.name === "string") {
		return value.name;
	}
	return "";
}

/** Maps a signature slot label and `nameKey` to candidate digital signature keys. */
export function slotSignatureInfo(
	role: string,
	nameKey?: string,
): { isPreparer: boolean; expectedRole: string; roleKeys: string[] } {
	const label = role.toLowerCase();
	const key = (nameKey ?? "").toLowerCase();
	const leaf = nameKey?.split(".").at(-1) ?? "";

	const isPreparer =
		label.includes("prepared") ||
		label.includes("submitted") ||
		label.includes("tabulated") ||
		label.includes("tallied") ||
		label.includes("consolidated") ||
		label.includes("recorded") ||
		label.includes("accomplished") ||
		key.endsWith(".preparer") ||
		key.endsWith(".preparedby");

	let expectedRole = role;
	let candidates: string[] = [];

	if (label.includes("president") || key.includes("president")) {
		expectedRole = "School President";
		candidates = ["president", "schoolPresident", "approvedBy"];
	} else if (
		label.includes("aqau") ||
		label.includes("qa director") ||
		key.includes("aqau") ||
		key.includes("qadirector")
	) {
		expectedRole = label.includes("vpaa") ? "AQAU / VPAA" : "AQAU";
		candidates = ["aqau", "qaDirector", "aqauDirector", "verifiedBy"];
	} else if (label.includes("vpaa") || key.includes("vpaa")) {
		expectedRole = "VPAA";
		candidates = [
			"vpaa",
			"avpVpaa",
			"vpAcademicAffairs",
			"endorsedBy",
			"approvedBy",
		];
	} else if (label.includes("dean") || key.includes("dean")) {
		expectedRole = "Dean";
		candidates = isPreparer
			? ["preparer", "preparedBy", "dean", "collegeDean"]
			: ["dean", "collegeDean", "reviewedBy"];
	} else if (
		label.includes("program chair") ||
		label.includes("progchair") ||
		key.includes("programchair")
	) {
		expectedRole = "Program Chair";
		candidates = isPreparer
			? ["preparer", "preparedBy", "program_chair", "programChair", "chair"]
			: ["program_chair", "programChair", "chair", "programChairReviewed"];
	} else if (
		label.includes("department chair") ||
		key.includes("departmentchair")
	) {
		expectedRole = "Department Chair";
		candidates = isPreparer
			? [
					"preparer",
					"preparedBy",
					"departmentChair",
					"program_chair",
					"programChair",
				]
			: ["departmentChair", "program_chair", "programChair"];
	} else if (
		label.includes("faculty") ||
		label.includes("instructor") ||
		key.includes("faculty")
	) {
		expectedRole = "Faculty";
		candidates = ["preparer", "preparedBy", "faculty", "instructor"];
	} else if (isPreparer) {
		expectedRole = "Preparer";
		candidates = ["preparer", "preparedBy"];
	}

	if (leaf && !candidates.includes(leaf)) {
		candidates.unshift(leaf);
	}
	if (isPreparer && !candidates.includes("preparer")) {
		candidates.unshift("preparer");
	}

	return {
		isPreparer,
		expectedRole,
		roleKeys: candidates,
	};
}

/** Resolves live sign-off metadata for one `SignatureSlot` from formData. */
export function resolveDigitalSignature(
	data: unknown,
	slot: SignatureSlot,
): DigitalSignatureStatus {
	const info = slotSignatureInfo(slot.role, slot.nameKey);
	const root = isRecord(data) ? data : {};
	const digitalMap = isRecord(root.__digitalSignatures)
		? root.__digitalSignatures
		: {};
	const sigMap = isRecord(root.signatures) ? root.signatures : {};

	for (const candidate of info.roleKeys) {
		const rawDigital = digitalMap[candidate];
		if (isRecord(rawDigital)) {
			return {
				signed: rawDigital.signed === true,
				returned: rawDigital.returned === true,
				name:
					typeof rawDigital.name === "string"
						? rawDigital.name
						: readSignatureName(getByPath(root, slot.nameKey)),
				role:
					typeof rawDigital.role === "string"
						? rawDigital.role
						: info.expectedRole,
				signedAt:
					typeof rawDigital.signedAt === "string"
						? rawDigital.signedAt
						: undefined,
				returnedAt:
					typeof rawDigital.returnedAt === "string"
						? rawDigital.returnedAt
						: undefined,
				returnedBy:
					typeof rawDigital.returnedBy === "string"
						? rawDigital.returnedBy
						: undefined,
				comment:
					typeof rawDigital.comment === "string" ? rawDigital.comment : null,
				...info,
			};
		}
		const rawSig = sigMap[candidate];
		if (isRecord(rawSig) && "signed" in rawSig) {
			return {
				signed: rawSig.signed === true,
				name:
					typeof rawSig.name === "string"
						? rawSig.name
						: readSignatureName(getByPath(root, slot.nameKey)),
				signedAt:
					typeof rawSig.signedAt === "string" ? rawSig.signedAt : undefined,
				...info,
			};
		}
	}

	const rawAtPath = getByPath(root, slot.nameKey);
	if (isRecord(rawAtPath) && "signed" in rawAtPath) {
		return {
			signed: rawAtPath.signed === true,
			name: readSignatureName(rawAtPath),
			signedAt:
				typeof rawAtPath.signedAt === "string" ? rawAtPath.signedAt : undefined,
			...info,
		};
	}

	return {
		signed: false,
		name: readSignatureName(rawAtPath) || undefined,
		...info,
	};
}

/** Formats an ISO signature timestamp compactly for UI cards and PDF blocks. */
export function formatSignatureTimestamp(iso: string | undefined): string {
	if (!iso) return "";
	const parsed = new Date(iso);
	if (Number.isNaN(parsed.getTime())) return iso;
	return parsed.toLocaleString("en-PH", {
		year: "numeric",
		month: "short",
		day: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	});
}
