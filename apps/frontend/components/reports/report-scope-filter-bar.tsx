"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** 3-control Report Scope Filter Bar — Program / Subject (Course) / Instructor. */
export interface ReportScope {
	program: string;
	subject: string;
	instructor: string;
}

export const EMPTY_REPORT_SCOPE: ReportScope = {
	program: "",
	subject: "",
	instructor: "",
};

/** Map UI scope → backend `program_code` / `course_code` / `instructor_name`. */
export function scopeToParams(scope: ReportScope): {
	program_code?: string;
	course_code?: string;
	instructor_name?: string;
} {
	return {
		...(scope.program.trim() ? { program_code: scope.program.trim() } : {}),
		...(scope.subject.trim() ? { course_code: scope.subject.trim() } : {}),
		...(scope.instructor.trim()
			? { instructor_name: scope.instructor.trim() }
			: {}),
	};
}

export function ReportScopeFilterBar({
	scope,
	onChange,
	onApply,
	programs,
	courses,
	instructors,
}: {
	scope: ReportScope;
	onChange: (next: ReportScope) => void;
	onApply?: () => void;
	programs?: { code: string; name: string }[];
	courses?: { code: string; title: string }[];
	instructors?: string[];
}) {
	return (
		<div className="border-border bg-card flex flex-wrap items-end gap-2 rounded-xl border p-3">
			<label className="text-xs">
				<span className="text-muted-foreground mb-1 block">Program</span>
				<Input
					value={scope.program}
					list="scope-programs"
					placeholder="All programs"
					className="h-9 w-36 rounded-lg"
					onChange={(e) => onChange({ ...scope, program: e.target.value })}
				/>
				{programs ? (
					<datalist id="scope-programs">
						{programs.map((p) => (
							<option key={p.code} value={p.code}>
								{p.name}
							</option>
						))}
					</datalist>
				) : null}
			</label>
			<label className="text-xs">
				<span className="text-muted-foreground mb-1 block">
					Subject / Course
				</span>
				<Input
					value={scope.subject}
					list="scope-courses"
					placeholder="All subjects"
					className="h-9 w-36 rounded-lg"
					onChange={(e) => onChange({ ...scope, subject: e.target.value })}
				/>
				{courses ? (
					<datalist id="scope-courses">
						{courses.map((c) => (
							<option key={c.code} value={c.code}>
								{c.title}
							</option>
						))}
					</datalist>
				) : null}
			</label>
			<label className="text-xs">
				<span className="text-muted-foreground mb-1 block">Instructor</span>
				<Input
					value={scope.instructor}
					list="scope-instructors"
					placeholder="All instructors"
					className="h-9 w-44 rounded-lg"
					onChange={(e) => onChange({ ...scope, instructor: e.target.value })}
				/>
				{instructors ? (
					<datalist id="scope-instructors">
						{instructors.map((name) => (
							<option key={name} value={name} />
						))}
					</datalist>
				) : null}
			</label>
			{onApply ? (
				<Button
					type="button"
					variant="outline"
					size="sm"
					className="rounded-full"
					onClick={onApply}
				>
					Apply scope
				</Button>
			) : null}
		</div>
	);
}
