import { NextResponse } from "next/server";
import { AppError } from "./db.mjs";

export const json = (data, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

export function failure(error) {
  if (error instanceof AppError) return json({ error: error.message }, error.status);
  if (error.code === "23505") return json({ error: "Ya existe un registro con esos datos o el recurso está ocupado." }, 409);
  if (["23503", "23514", "22001", "22003", "22007", "22008"].includes(error.code)) {
    return json({ error: "Verifica los datos del formulario y que los registros seleccionados sigan disponibles." }, 400);
  }
  if (["40001","40P01"].includes(error.code)) return json({ error: "Hubo otra operación en paralelo. Intenta nuevamente." }, 409);
  if (error.code === "42P01") return json({ error: "El esquema de Sistema Integra todavía no está disponible en la base de datos." }, 503);
  console.error("Sistema Integra · error", error.code ?? error.name);
  return json({ error: "No se pudo completar la operación. Revisa la conexión e intenta nuevamente." }, 503);
}

export function csv(rows) {
  if (!rows.length) return "";
  const quote = value => {
    let cell = String(value ?? "");
    if (/^[\s\u0000-\u001f]*[=+\-@]/.test(cell) || /^[\t\r\n]/.test(cell)) cell = "'" + cell;
    return '"' + cell.replaceAll('"', '""') + '"';
  };
  return [Object.keys(rows[0]), ...rows.map(row => Object.values(row))].map(row => row.map(quote).join(",")).join("\r\n");
}

export function download(body, filename) {
  return new Response("\uFEFF" + body, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="' + filename + '"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
