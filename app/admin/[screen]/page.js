import { PanelPage } from "../panel-page";

export default async function Page({params,searchParams}) {
  const {screen} = await params;
  const {accion} = await searchParams;
  return <PanelPage screen={screen} action={accion} />;
}
