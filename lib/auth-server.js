import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cookie, userForToken } from "./session.mjs";

export const getPanelUser = cache(async () => {
  const store = await cookies();
  return userForToken(store.get(cookie)?.value);
});

export async function requirePanelUser() {
  const user = await getPanelUser();
  if (!user) redirect("/login");
  return user;
}
