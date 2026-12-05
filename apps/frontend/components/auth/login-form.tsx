"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Mail } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toastError } from "@/components/ui/toast";
import {
	DEV_ACCOUNT_PASSWORD,
	type DevAccountId,
	devAccountEmail,
} from "@/lib/dev-accounts";
import { signInWithEmail } from "@/server/actions/auth";

const formSchema = z.object({
	email: z
		.string()
		.min(1, { message: "Email is required." })
		.pipe(
			z.email({
				message:
					"Enter a valid email address including @domain, e.g. name@jmcfi.edu.ph.",
			}),
		),
	password: z.string().min(8, {
		message: "Password must be at least 8 characters.",
	}),
});

interface LoginFormProps {
	/** Route to redirect to after a successful sign-in. */
	next?: string;
	/** Show dev-only one-click sign-in buttons for seeded `@jmcfi.edu.ph` accounts. */
	showDevQuickLogin?: boolean;
}

const QUICK_DEMO_ACCOUNTS: { id: DevAccountId; label: string }[] = [
	{ id: "faculty", label: "Faculty" },
	{ id: "faculty1", label: "Faculty 2" },
	{ id: "program_chair", label: "Program Chair" },
	{ id: "dean", label: "Dean" },
	{ id: "aqau", label: "AQAU" },
	{ id: "vpaa", label: "VPAA" },
];

export const LoginForm = ({
	next = "/dashboard",
	showDevQuickLogin = false,
}: LoginFormProps) => {
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const form = useForm<z.infer<typeof formSchema>>({
		resolver: zodResolver(formSchema),
		// NOTE: surface field errors as soon as the user leaves the field, not only
		// on submit — a silently blocked submit reads as "nothing happened".
		mode: "onTouched",
		defaultValues: {
			email: "",
			password: "",
		},
	});

	async function performSignIn(email: string, password: string) {
		setSubmitting(true);
		setError(null);
		const result = await signInWithEmail({
			email,
			password,
			next,
		});
		if (!result.ok) {
			setError(result.error);
			setSubmitting(false);
			toastError({
				scope: "auth:login",
				title: "Sign-in failed",
				description: result.error,
			});
		}
	}

	async function onSubmit(values: z.infer<typeof formSchema>) {
		await performSignIn(values.email, values.password);
	}

	return (
		<form onSubmit={form.handleSubmit(onSubmit)}>
			<div className="space-y-6">
				<Controller
					control={form.control}
					name="email"
					render={({ field, fieldState }) => (
						<Field invalid={fieldState.invalid}>
							<FieldLabel>Email</FieldLabel>
							<Input
								aria-invalid={fieldState.invalid}
								autoComplete="email"
								className="bg-background"
								placeholder="Enter your email"
								type="email"
								{...field}
							/>
							<FieldError>{fieldState.error?.message}</FieldError>
						</Field>
					)}
				/>

				<Controller
					control={form.control}
					name="password"
					render={({ field, fieldState }) => (
						<Field invalid={fieldState.invalid}>
							<FieldLabel>Password</FieldLabel>
							<Input
								aria-invalid={fieldState.invalid}
								autoComplete="current-password"
								className="bg-background"
								placeholder="Enter your password"
								type="password"
								{...field}
							/>
							<FieldError>{fieldState.error?.message}</FieldError>
						</Field>
					)}
				/>
			</div>

			{error && <p className="text-destructive mt-4 text-sm">{error}</p>}

			<Button
				className="mt-6 w-full hover:cursor-pointer"
				disabled={submitting}
				type="submit"
			>
				<Mail className="mr-2" />
				{submitting ? "Signing in…" : "Continue with Email"}
			</Button>

			{showDevQuickLogin && (
				<div className="border-border/70 bg-background/70 mt-6 rounded-lg border p-3">
					<p className="text-muted-foreground mb-2 text-xs font-medium">
						Quick Demo Sign-In (Dev Only · password:{" "}
						<code>{DEV_ACCOUNT_PASSWORD}</code>)
					</p>
					<div className="grid grid-cols-2 gap-1.5">
						{QUICK_DEMO_ACCOUNTS.map((account) => {
							const email = devAccountEmail(account.id);
							return (
								<Button
									key={account.id}
									type="button"
									size="sm"
									variant="outline"
									className="h-auto justify-start rounded-lg px-2.5 py-1.5 text-left text-xs"
									disabled={submitting}
									title={email}
									onClick={() =>
										void performSignIn(email, DEV_ACCOUNT_PASSWORD)
									}
								>
									<span className="truncate font-medium">{account.label}</span>
								</Button>
							);
						})}
					</div>
				</div>
			)}
		</form>
	);
};
