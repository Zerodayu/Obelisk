"use client";

import {
	type ColumnDef,
	type PaginationState,
	type SortingState,
	useTable,
} from "@tanstack/react-table";
import Avatar from "boring-avatars";
import { useAtomValue, useSetAtom } from "jotai";
import {
	BookOpenIcon,
	Building2Icon,
	CalendarIcon,
	CircleAlertIcon,
	CircleCheckIcon,
	FunnelXIcon,
	GraduationCapIcon,
	ListFilterIcon,
	TargetIcon,
} from "lucide-react";
import {
	type RefObject,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";

import { ContextRequired } from "@/components/forms/context-required";
import { Badge } from "@/components/reui/badge";
import {
	DataGrid,
	DataGridContainer,
	type DataGridFeatures,
	dataGridFeatures,
} from "@/components/reui/data-grid/data-grid";
import { DataGridPagination } from "@/components/reui/data-grid/data-grid-pagination";
import { DataGridScrollArea } from "@/components/reui/data-grid/data-grid-scroll-area";
import { DataGridTable } from "@/components/reui/data-grid/data-grid-table";
import {
	createFilter,
	type Filter,
	type FilterFieldConfig,
	Filters,
} from "@/components/reui/filters";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { canAccess } from "@/lib/role-access";
import {
	programsAtom,
	selectedClassSectionIdAtom,
	selectedProgramIdAtom,
	selectedTermIdAtom,
	termsAtom,
} from "@/lib/store/atoms/academic";
import {
	cohortStudentsDataAtom,
	cohortStudentsProgramIdAtom,
	cohortStudentsTermIdAtom,
} from "@/lib/store/atoms/attainments";
import { userAtom } from "@/lib/store/atoms/user";
import { cn } from "@/lib/utils";

type YearKey = "Y1" | "Y2" | "Y3" | "Y4";

const YEAR_KEYS: YearKey[] = ["Y1", "Y2", "Y3", "Y4"];

const COHORT_COLORS: Record<YearKey, string> = {
	Y1: "bg-chart-1",
	Y2: "bg-info",
	Y3: "bg-chart-3",
	Y4: "bg-success",
};

// NOTE: students whose year level is missing still show (as "—") instead of being hidden.
const UNASSIGNED_COHORT = "—";

/** One row per student, backed by `GET /rollup/cohort-tracking/students`. */
interface CohortStudentRow {
	studentId: string;
	studentName: string;
	studentNumber: string;
	yearLevel: number | null;
	cloScores: Record<string, number>;
	ploScores: Record<string, number>;
	status: "MET" | "NOT MET";
	sectionIds: string[];
}

function cohortLabel(yearLevel: number | null): string {
	return yearLevel === null ? UNASSIGNED_COHORT : `Y${yearLevel}`;
}

/** Compact term label for filter options, e.g. "2025-2026 · 1st Sem". */
function termOptionLabel(term: {
	schoolYear: string;
	semester: string;
}): string {
	const semester =
		term.semester === "1"
			? "1st Sem"
			: term.semester === "2"
				? "2nd Sem"
				: `Sem ${term.semester}`;
	return `${term.schoolYear} · ${semester}`;
}

// NOTE: program/term atoms are single-valued — lock their filter operator to "is".
const IS_OPERATOR = [{ value: "is", label: "is" }];

function matchesFilter(student: CohortStudentRow, filter: Filter): boolean {
	const { field, operator, values } = filter;

	if (field === "cohort") {
		const value = cohortLabel(student.yearLevel);
		switch (operator) {
			case "is":
				return values.length === 0 || values.includes(value);
			case "is_not":
				return values.length === 0 || !values.includes(value);
			case "is_any_of":
				return values.length === 0 || values.includes(value);
			case "is_not_any_of":
				return values.length === 0 || !values.includes(value);
			default:
				return true;
		}
	}

	// NOTE: program/term scope the fetch itself (rows carry neither) — chips pass through row matching.
	if (field === "program" || field === "term") {
		return true;
	}

	if (field === "section") {
		// NOTE: a student can sit in several sections in the term — any-match semantics per operator.
		const has = (v: unknown) => student.sectionIds.includes(v as string);
		switch (operator) {
			case "is":
				return values.length === 0 || has(values[0]);
			case "is_not":
				return values.length === 0 || !has(values[0]);
			case "is_any_of":
				return values.length === 0 || values.some(has);
			case "is_not_any_of":
				return values.length === 0 || !values.some(has);
			case "includes_all":
				return values.every(has);
			case "excludes_all":
				return !values.some(has);
			default:
				return true;
		}
	}

	if (field === "status") {
		const match = (v: unknown) =>
			v === "met" ? "MET" === student.status : "NOT MET" === student.status;
		switch (operator) {
			case "is":
				return values.length === 0 || match(values[0]);
			case "is_not":
				return values.length === 0 || !match(values[0]);
			case "is_any_of":
				return values.some(match);
			case "is_not_any_of":
				return !values.some(match);
			default:
				return true;
		}
	}

	return true;
}

function applyFilters(
	data: CohortStudentRow[],
	filters: Filter[],
): CohortStudentRow[] {
	if (filters.length === 0) return data;
	return data.filter((student) =>
		filters.every((f) => matchesFilter(student, f)),
	);
}

function AttainmentCell({ score }: { score: number | undefined }) {
	if (score === undefined) {
		return <span className="text-muted-foreground">—</span>;
	}
	const met = score >= 70;
	return (
		<div className="flex flex-col items-center gap-0.5">
			<Badge variant={met ? "success-outline" : "warning-outline"}>
				{met ? "MET" : "NOT MET"}
			</Badge>
			<span className="text-muted-foreground font-mono text-xs tabular-nums">
				{score.toFixed(1)}%
			</span>
		</div>
	);
}

export function CohortTrackingGrid({
	filtersPortalContainer,
}: {
	// NOTE: when set (inside a modal dialog), filter menus portal into the dialog subtree so they are not inerted.
	filtersPortalContainer?: HTMLElement | RefObject<HTMLElement | null> | null;
}) {
	const payload = useAtomValue(cohortStudentsDataAtom);
	const user = useAtomValue(userAtom);
	const barSectionId = useAtomValue(selectedClassSectionIdAtom);
	const barProgramId = useAtomValue(selectedProgramIdAtom);
	const barTermId = useAtomValue(selectedTermIdAtom);
	const localProgramId = useAtomValue(cohortStudentsProgramIdAtom);
	const localTermId = useAtomValue(cohortStudentsTermIdAtom);
	const setLocalProgramId = useSetAtom(cohortStudentsProgramIdAtom);
	const setLocalTermId = useSetAtom(cohortStudentsTermIdAtom);
	const programsList = useAtomValue(programsAtom);
	const termsList = useAtomValue(termsAtom);
	const students = payload?.students ?? [];
	const cloCodes = payload?.cloCodes ?? [];
	const ploCodes = payload?.ploCodes ?? [];
	const sections = payload?.sections ?? [];

	const [pagination, setPagination] = useState<PaginationState>({
		pageIndex: 0,
		pageSize: 10,
	});
	const [sorting, setSorting] = useState<SortingState>([
		{ id: "name", desc: false },
	]);
	// NOTE: seed the local overrides from the bar on open, reset on unmount so the next open re-seeds — the bar stays the source of truth and local edits never write back.
	const effectiveProgramId = (localProgramId ?? barProgramId).trim();
	const effectiveTermId = (localTermId ?? barTermId).trim();
	useEffect(() => {
		setLocalProgramId(barProgramId);
		setLocalTermId(barTermId);
		return () => {
			setLocalProgramId(null);
			setLocalTermId(null);
		};
	}, [barProgramId, barTermId, setLocalProgramId, setLocalTermId]);

	const [filters, setFilters] = useState<Filter[]>(() => {
		const initial: Filter[] = [];
		if (barProgramId.trim()) {
			initial.push(createFilter("program", "is", [barProgramId.trim()]));
		}
		if (barTermId.trim()) {
			initial.push(createFilter("term", "is", [barTermId.trim()]));
		}
		initial.push(
			createFilter("cohort", "is_any_of", [...YEAR_KEYS, UNASSIGNED_COHORT]),
		);
		// NOTE: seeded from the action bar's class — edits here are local only and never write back to the bar.
		if (canAccess(user?.role, "captureClassRecords") && barSectionId.trim()) {
			initial.push(createFilter("section", "is_any_of", [barSectionId.trim()]));
		}
		return initial;
	});

	const filteredData = useMemo(
		() => applyFilters(students, filters),
		[students, filters],
	);

	const handleFiltersChange = useCallback(
		(next: Filter[]) => {
			const valueOf = (field: string) =>
				String(next.find((filter) => filter.field === field)?.values[0] ?? "");
			const nextProgramId = valueOf("program");
			const nextTermId = valueOf("term");
			let effective = next;
			if (nextProgramId !== effectiveProgramId) {
				// NOTE: local cascade mirrors the bar — a new program invalidates term + section locally.
				setLocalProgramId(nextProgramId);
				setLocalTermId("");
				effective = effective.filter(
					(filter) => filter.field !== "section" && filter.field !== "term",
				);
			} else if (nextTermId !== effectiveTermId) {
				setLocalTermId(nextTermId);
				effective = effective.filter((filter) => filter.field !== "section");
			}
			setFilters(effective);
			setPagination((prev) => ({ ...prev, pageIndex: 0 }));
		},
		[effectiveProgramId, effectiveTermId, setLocalProgramId, setLocalTermId],
	);

	const fields: FilterFieldConfig[] = useMemo(
		() => [
			{
				group: "Program",
				fields: [
					{
						key: "program",
						label: "Program",
						icon: <Building2Icon />,
						type: "select",
						defaultOperator: "is",
						operators: IS_OPERATOR,
						options: programsList.map((entry) => ({
							value: entry.id,
							label:
								entry.name && entry.name !== entry.code
									? `${entry.code} — ${entry.name}`
									: entry.code,
						})),
					},
				],
			},
			{
				group: "Term",
				fields: [
					{
						key: "term",
						label: "Term",
						icon: <CalendarIcon />,
						type: "select",
						className: "w-fit",
						defaultOperator: "is",
						operators: IS_OPERATOR,
						options: termsList.map((entry) => ({
							value: entry.id,
							label: termOptionLabel(entry),
						})),
					},
				],
			},
			{
				group: "Cohort",
				fields: [
					{
						key: "cohort",
						label: "Cohort",
						icon: <GraduationCapIcon />,
						type: "multiselect",
						className: "w-44",
						defaultOperator: "is_any_of",
						options: [
							...YEAR_KEYS.map((year) => ({
								value: year,
								label: year,
								icon: (
									<div
										className={cn(
											"size-2.25 shrink-0 rounded-full",
											COHORT_COLORS[year],
										)}
									/>
								),
							})),
							{
								value: UNASSIGNED_COHORT,
								label: "Unassigned",
								icon: (
									<div className="bg-muted-foreground size-2.25 shrink-0 rounded-full" />
								),
							},
						],
					},
				],
			},
			{
				group: "Section",
				fields: [
					{
						key: "section",
						label: "Section",
						icon: <BookOpenIcon />,
						type: "multiselect",
						className: "w-56",
						defaultOperator: "is_any_of",
						options: sections.map((section) => ({
							value: section.id,
							label: section.label,
						})),
					},
				],
			},
			{
				group: "Status",
				fields: [
					{
						key: "status",
						label: "Attainment status",
						icon: <TargetIcon />,
						type: "multiselect",
						className: "w-48",
						defaultOperator: "is_any_of",
						options: [
							{
								value: "met",
								label: "MET",
								icon: <CircleCheckIcon className="stroke-success" />,
							},
							{
								value: "not-met",
								label: "NOT MET",
								icon: <CircleAlertIcon className="stroke-warning" />,
							},
						],
					},
				],
			},
		],
		[sections, programsList, termsList],
	);

	const columns = useMemo<ColumnDef<DataGridFeatures, CohortStudentRow>[]>(
		() => [
			{
				accessorKey: "studentName",
				id: "name",
				header: "Student",
				cell: ({ row }) => (
					<div className="flex items-center gap-3">
						<Avatar name={row.original.studentName} variant="beam" size={32} />
						<div className="space-y-px">
							<div className="text-foreground font-medium">
								{row.original.studentName}
							</div>
							<div className="text-muted-foreground font-mono text-xs">
								{row.original.studentNumber || "—"}
							</div>
						</div>
					</div>
				),
				size: 240,
				enableSorting: true,
				enableHiding: false,
			},
			{
				accessorFn: (row) => row.yearLevel ?? 0,
				id: "cohort",
				header: "Cohort",
				cell: ({ row }) => {
					const label = cohortLabel(row.original.yearLevel);
					const year = row.original.yearLevel;
					return (
						<div className="flex items-center gap-2">
							{year !== null && (
								<div
									className={cn(
										"size-2.25 shrink-0 rounded-full",
										COHORT_COLORS[cohortLabel(year) as YearKey],
									)}
								/>
							)}
							<span className="text-foreground font-medium">{label}</span>
						</div>
					);
				},
				size: 90,
				enableSorting: true,
				enableHiding: false,
			},
			...cloCodes.map<ColumnDef<DataGridFeatures, CohortStudentRow>>(
				(code) => ({
					id: code,
					accessorFn: (row) => row.cloScores[code],
					header: code,
					cell: ({ row }) => (
						<AttainmentCell score={row.original.cloScores[code]} />
					),
					size: 130,
					enableSorting: true,
					enableHiding: true,
				}),
			),
			...ploCodes.map<ColumnDef<DataGridFeatures, CohortStudentRow>>(
				(code) => ({
					id: code,
					accessorFn: (row) => row.ploScores[code],
					header: code,
					cell: ({ row }) => (
						<AttainmentCell score={row.original.ploScores[code]} />
					),
					size: 130,
					enableSorting: true,
					enableHiding: true,
				}),
			),
			{
				accessorKey: "status",
				id: "status",
				header: "Status",
				cell: ({ row }) =>
					row.original.status === "MET" ? (
						<Badge variant="success-outline">MET</Badge>
					) : (
						<Badge variant="warning-outline">NOT MET</Badge>
					),
				size: 100,
				enableSorting: true,
				enableHiding: false,
			},
		],
		[cloCodes, ploCodes],
	);

	const table = useTable({
		features: dataGridFeatures,
		columns,
		data: filteredData,
		pageCount: Math.ceil((filteredData?.length || 0) / pagination.pageSize),
		getRowId: (row: CohortStudentRow) => row.studentId,
		state: {
			pagination,
			sorting,
		},
		onPaginationChange: setPagination,
		onSortingChange: setSorting,
	});

	if (!payload || students.length === 0) {
		return (
			<p className="text-muted-foreground text-sm">
				No per-student attainment for this program yet — upload a class record
				first.
			</p>
		);
	}

	return (
		<div className="space-y-2.5">
			<div className="flex items-start gap-2.5">
				<div className="flex-1">
					<Filters
						filters={filters}
						fields={fields}
						onChange={handleFiltersChange}
						portalContainer={filtersPortalContainer}
						shortcutKey="f"
						shortcutLabel="F"
						enableShortcut={true}
						trigger={
							<Button variant="outline">
								<ListFilterIcon />
								Add Filter
							</Button>
						}
					/>
				</div>

				{filters.length > 0 && (
					<Button variant="outline" onClick={() => handleFiltersChange([])}>
						<FunnelXIcon />
						Clear
					</Button>
				)}
			</div>

			<DataGrid
				table={table}
				recordCount={filteredData?.length || 0}
				tableLayout={{ headerSticky: true }}
			>
				<div className="w-full space-y-2.5">
					<DataGridContainer>
						<DataGridScrollArea className="h-96">
							<DataGridTable />
						</DataGridScrollArea>
					</DataGridContainer>
					<DataGridPagination />
				</div>
			</DataGrid>
		</div>
	);
}

/** Per-student breakdown dialog shared by the Program CQI kiosk and the action bar's More menu (all roles). */
// NOTE: the students endpoint is unit-scoped server-side, so no role gate lives here — an unpicked program shows a hint instead of the grid.
export function StudentBreakdownDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const programId = useAtomValue(selectedProgramIdAtom);
	// NOTE: filter menus portal into this wrapper inside the dialog — a modal dialog inerts everything outside its content, which would kill body-portaled menus (visible but unclickable).
	const menuContainerRef = useRef<HTMLDivElement>(null);
	return (
		<Dialog open={open} onOpenChange={(details) => onOpenChange(details.open)}>
			{/* NOTE: scale/translate-none — the content's transform properties would become the containing block for the fixed-positioned filter menus and offset them. */}
			<DialogContent size="5xl" className="translate-none scale-none">
				<DialogHeader>
					<DialogTitle>Per-Student PLO &amp; CLO Breakdown</DialogTitle>
					<DialogDescription>
						Student-level CLO and mapped PLO attainment records for the program
						and term in the filters.
					</DialogDescription>
				</DialogHeader>
				<DialogBody>
					<div ref={menuContainerRef}>
						{programId.trim() ? (
							<CohortTrackingGrid filtersPortalContainer={menuContainerRef} />
						) : (
							<ContextRequired scope="program" />
						)}
					</div>
				</DialogBody>
			</DialogContent>
		</Dialog>
	);
}
