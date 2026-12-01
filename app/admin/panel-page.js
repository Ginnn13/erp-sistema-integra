import { notFound } from "next/navigation";
import { requirePanelUser } from "../../lib/auth-server";
import { canView } from "../../lib/forms.mjs";
import { readScreen } from "../../lib/read.mjs";
import Integra from "../integra";

export async function PanelPage({screen,action}) {
  const user = await requirePanelUser();
  if (!canView(screen,user)) notFound();
  const data = await readScreen(screen,user);
  return <Integra key={screen} screen={screen} initialAction={typeof action === "string" ? action : ""} initialData={{...data,user}} />;
}
