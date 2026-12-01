import { requirePanelUser } from "../../lib/auth-server";

export const metadata = { title:"Panel de operaciones", robots:{index:false,follow:false} };

export default async function Layout({children}) {
  await requirePanelUser();
  return children;
}
