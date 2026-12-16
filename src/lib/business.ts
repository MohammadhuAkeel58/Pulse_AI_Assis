import { requireSession } from "./auth/current";

// The business of the logged-in staff member. Every dashboard page and action
// uses this, so nothing can be read or changed without logging in, and staff
// only ever see their own business's data.
export async function getCurrentBusiness() {
  return (await requireSession()).business;
}
