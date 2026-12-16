import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/current";
import { SubmitButton } from "../submit-button";
import { login } from "./actions";

const ERRORS: Record<string, string> = {
  invalid: "Wrong email or password.",
  locked: "Too many wrong tries. Please wait 15 minutes and try again.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  if (await getSession()) redirect("/");
  const { error, next } = await searchParams;
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <form action={login} className="card w-full max-w-sm space-y-4">
        <div>
          <h1 className="text-xl font-semibold">Pulse Assistant</h1>
          <p className="text-sm text-slate-500">Staff login</p>
        </div>
        {error && ERRORS[error] && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{ERRORS[error]}</div>
        )}
        <input type="hidden" name="next" value={next ?? "/"} />
        <label className="block text-sm">
          Email
          <input name="email" type="email" required autoComplete="username" className="mt-1" />
        </label>
        <label className="block text-sm">
          Password
          <input name="password" type="password" required autoComplete="current-password" className="mt-1" />
        </label>
        <SubmitButton>Log in</SubmitButton>
      </form>
    </div>
  );
}
