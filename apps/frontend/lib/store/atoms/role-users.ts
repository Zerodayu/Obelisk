/**
 * Role-name options for signature dropdowns, scoped to the academic context.
 * The backend returns names/scope ids only (`GET /auth/role-names`).
 */

import { atom } from "jotai";

import { api } from "@/lib/api-client";
import { atomWithAsyncData } from "@/lib/store/async-atom";
import {
	programsAtom,
	selectedProgramIdAtom,
} from "@/lib/store/atoms/academic";

interface RoleNames {
	programChairs: Array<{ programId: string; name: string }>;
	deans: Array<{ departmentId: string; name: string }>;
	aqau: string[];
	vpaa: string[];
}

export type { RoleUserKind, RoleUserOption } from "@/lib/forms/role-users";

import type { RoleUserKind, RoleUserOption } from "@/lib/forms/role-users";

export const { dataAtom: roleNamesDataAtom, refreshAtom: refreshRoleNames } =
	atomWithAsyncData<RoleNames | null>(null, (_get, signal) =>
		api.get<RoleNames>("/auth/role-names", { signal }),
	);

/** Options per role kind, filtered to the picked program/department. */
export const roleUserOptionsAtom = atom<Record<RoleUserKind, RoleUserOption[]>>(
	(get) => {
		const names = get(roleNamesDataAtom);
		const programId = get(selectedProgramIdAtom);
		const departmentId = get(programsAtom).find(
			(program) => program.id === programId,
		)?.departmentId;
		const option = (name: string): RoleUserOption => ({
			value: name,
			label: name,
		});
		return {
			chair:
				names?.programChairs
					.filter((user) => user.programId === programId)
					.map((user) => option(user.name)) ?? [],
			dean:
				names?.deans
					.filter((user) => user.departmentId === departmentId)
					.map((user) => option(user.name)) ?? [],
			aqau: names?.aqau.map(option) ?? [],
			vpaa: names?.vpaa.map(option) ?? [],
		};
	},
);
