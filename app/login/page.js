import Link from "next/link";
import { redirect } from "next/navigation";
import { getPanelUser } from "../../lib/auth-server";
import { Brand } from "../brand";
import LoginForm from "./login-form";

export const metadata = {title:"Acceso de personal",robots:{index:false,follow:false}};

export default async function Page() {
  if (await getPanelUser()) redirect("/admin");
  return <main className="auth-page">
    <div className="auth-wrap"><Brand />
      <section className="auth-card">
        <h1>Acceso de personal</h1>
        <p>Ingresa con la cuenta asignada por tu equipo de operaciones.</p>
        <LoginForm />
      </section>
      <Link href="/" className="auth-back">← Volver al sitio público</Link>
    </div>
  </main>;
}
