import Link from "next/link";
import { Brand } from "../brand";
import "./public.css";

export default function PublicLayout({children}) {
  return <div className="public-site">
    <a className="skip-link" href="#contenido">Ir al contenido</a>
    <header className="public-header">
      <div className="public-container public-header-inner">
        <Brand />
        <nav aria-label="Navegación pública">
          <Link href="/rastreo">Rastreo</Link><Link href="/terminales" prefetch={false}>Terminales</Link><Link href="/salidas" prefetch={false}>Salidas</Link>
        </nav>
        <Link className="staff-link" href="/login" prefetch={false}>Acceso de personal <span aria-hidden="true">↗</span></Link>
      </div>
    </header>
    <main id="contenido">{children}</main>
    <footer className="public-footer">
      <div className="public-container public-footer-inner">
        <Brand />
        <span>Transporte interprovincial y encomiendas</span>
        <Link href="/login" prefetch={false}>Acceso de personal</Link>
      </div>
    </footer>
  </div>;
}
