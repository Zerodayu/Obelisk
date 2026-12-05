import { redirect } from "next/navigation";

export default function LegacyEscalationRedirectPage() {
	redirect("/workflow/escalation");
}
