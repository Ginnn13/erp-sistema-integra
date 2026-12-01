import "./globals.css";

export const metadata = {
  title: { default:"Integra Envíos",template:"%s | Integra Envíos" },
  description: "Gestión de transporte y encomiendas",
};

export default function Layout({ children }) {
  return <html lang="es-PE"><body>{children}</body></html>;
}
