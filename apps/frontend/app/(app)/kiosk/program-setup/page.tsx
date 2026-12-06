import { redirect } from "next/navigation";

export default function LegacyProgramSetupRedirectPage() {
	redirect("/workflow/program-setup");
}
