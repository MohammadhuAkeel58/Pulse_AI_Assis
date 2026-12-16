"use client";

import { useFormStatus } from "react-dom";

// A form button that shows "Working…" while the server is busy.
export function SubmitButton({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn" disabled={pending}>
      {pending ? "Working…" : children}
    </button>
  );
}
