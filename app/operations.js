"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const active = new Set([
  "activo",
  "activa",
  "entregada",
  "pagado",
  "pagada",
  "finalizado",
  "emitido",
  "embarcado",
]);
const inactive = new Set([
  "inactivo",
  "inactiva",
  "anulada",
  "anulado",
  "cancelado",
  "entrega fallida",
  "rechazado",
]);
const states = {
  cuentas: ["activo", "inactivo"],
  clientes: ["activo", "inactivo"],
  terminales: ["activa", "inactiva"],
  tarifas: ["activa", "inactiva"],
  vehiculos: ["activo", "inactivo"],
  conductores: ["activo", "inactivo"],
  rutas: ["activa", "inactiva"],
  servicios: ["programado", "en curso", "finalizado", "cancelado"],
  pasajes: ["reservado", "emitido", "embarcado", "postergado", "anulado"],
  ocupacion: ["reservado", "emitido", "embarcado"],
  pagos: ["pendiente", "pagado", "rechazado", "anulado"],
  incidencias: ["pendiente", "reprogramar", "devolver"],
};
const shipmentStates = [
  "Registrada",
  "Pagada",
  "En tránsito",
  "En sucursal de destino",
  "En reparto",
  "Entregada",
  "Entrega fallida",
  "Reprogramada",
  "En devolución",
  "Anulada",
];
const whole = new Intl.NumberFormat("es-PE");
const day = new Intl.DateTimeFormat("es-PE", {
  weekday: "short",
  timeZone: "UTC",
});
const stamp = new Intl.DateTimeFormat("es-PE", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "America/Lima",
});
const metricNotes = {
  Encomiendas: "Total registradas",
  "Servicios en ruta": "En ejecución ahora",
  "Entregas confirmadas": "Total validadas",
  "Incidencias pendientes": "Por resolver",
};

export function Status({ value }) {
  const state = String(value).toLowerCase();
  const className = active.has(state)
    ? "positive"
    : inactive.has(state)
      ? "negative"
      : "neutral";
  return (
    <span className={"tag " + className}>
      <i aria-hidden="true" />
      {value}
    </span>
  );
}

export async function request(url, options = {}) {
  const response = await fetch(url, { cache: "no-store", ...options });
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw new Error("El servidor no devolvió una respuesta válida.");
  const body = await response.json();
  if (response.status === 401) window.location.assign("/login");
  if (!response.ok)
    throw new Error(body.error ?? "No se pudo completar la operación.");
  return body;
}

function formatCell(col, value) {
  if (value === null || value === undefined) return "—";
  if (col === "S/")
    return (
      "S/ " +
      Number(value).toLocaleString("es-PE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  if (col === "Estado" || col === "Resolución") return <Status value={value} />;
  return value;
}

export function Table({
  data,
  screen,
  canEdit,
  onEdit,
  onDocument,
  readOnly = false,
}) {
  const [term, setTerm] = useState("");
  const [state, setState] = useState("");
  const [page, setPage] = useState(1);
  const [filtered, setFiltered] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const custom = term.trim() !== "" || state !== "" || page !== 1;
  useEffect(() => {
    if (!custom) return;
    const abort = new AbortController();
    const params = new URLSearchParams({
      pantalla: screen,
      tabla: data.key,
      q: term,
      estado: state,
      pagina: String(page),
    });
    const timer = setTimeout(() => {
      request("/api/erp?" + params, { signal: abort.signal })
        .then(({ data }) => {
          setFiltered(data);
          setError("");
        })
        .catch((error) => {
          if (error.name !== "AbortError") setError(error.message);
        })
        .finally(() => {
          if (!abort.signal.aborted) setLoading(false);
        });
    }, 220);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [custom, data, page, screen, state, term]);

  function change(set, value) {
    set(value);
    setPage(1);
    setError("");
    setLoading(true);
    setFiltered(null);
  }
  function navigate(value) {
    setPage(value);
    setError("");
    setLoading(true);
    setFiltered(null);
  }
  const current = custom ? filtered : data;
  const busy = custom && loading;
  const statuses =
    states[data.key] ??
    (["encomiendas", "guias", "carga", "eventos"].includes(data.key)
      ? shipmentStates
      : []);
  const showActions =
    !readOnly &&
    (current?.rows.some((row) => row._edit && canEdit(row._edit)) ||
      ["guias", "pagos"].includes(data.key));
  return (
    <section className="card data-card" aria-busy={busy}>
      <div className="card-head">
        <h2>{data.title}</h2>
        {!readOnly && (
          <div className="table-tools">
            <label className="search">
              <span className="sr-only">Buscar en {data.title}</span>
              <input
                type="search"
                placeholder="Buscar registros"
                value={term}
                maxLength={120}
                onChange={(event) => change(setTerm, event.target.value)}
              />
            </label>
            {statuses.length > 0 && (
              <label>
                <span className="sr-only">
                  Filtrar por estado en {data.title}
                </span>
                <select
                  value={state}
                  onChange={(event) => change(setState, event.target.value)}
                >
                  <option value="">Todos los estados</option>
                  {statuses.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
      </div>
      {error && custom ? (
        <p className="inline-error" role="alert">
          {error}
        </p>
      ) : !current ? (
        <p className="empty" role="status">
          Buscando registros…
        </p>
      ) : !current.rows.length ? (
        <p className="empty">
          {custom
            ? "No se encontraron coincidencias."
            : "Todavía no hay registros."}
        </p>
      ) : (
        <div
          className="table-wrap"
          tabIndex={0}
          role="region"
          aria-label={data.title}
        >
          <table>
            <thead>
              <tr>
                {data.columns.map((key) => (
                  <th scope="col" key={key}>
                    {key}
                  </th>
                ))}
                {showActions && <th scope="col">Acciones</th>}
              </tr>
            </thead>
            <tbody>
              {(readOnly ? current.rows.slice(0, 5) : current.rows).map(
                (row, index) => (
                  <tr key={row._id ?? index}>
                    {data.columns.map((key) => (
                      <td key={key}>
                        {key === "Manifiesto" ? (
                          <a href={"/api/manifest/" + row.Servicio}>
                            {row[key]} · CSV
                          </a>
                        ) : (
                          formatCell(key, row[key])
                        )}
                      </td>
                    ))}
                    {showActions && (
                      <td>
                        {row._edit && canEdit(row._edit) && (
                          <button
                            type="button"
                            className="table-action"
                            onClick={() => onEdit(row._edit, row._id)}
                          >
                            Editar
                          </button>
                        )}
                        {data.key === "guias" && (
                          <button
                            type="button"
                            className="table-action"
                            onClick={() => onDocument("guia", row.Guía)}
                          >
                            Abrir guía
                          </button>
                        )}
                        {data.key === "pagos" && row.Número && (
                          <button
                            type="button"
                            className="table-action"
                            onClick={() => onDocument("pago", row._document)}
                          >
                            Abrir comprobante
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}
      {!readOnly && (current?.more || page > 1) && (
        <div className="table-pages">
          <span>Página {page}</span>
          <button
            className="secondary"
            disabled={page <= 1 || busy}
            onClick={() => navigate(page - 1)}
          >
            Anterior
          </button>
          <button
            className="secondary"
            disabled={!current?.more || busy}
            onClick={() => navigate(page + 1)}
          >
            Siguiente
          </button>
        </div>
      )}
    </section>
  );
}

export function Metrics({ data }) {
  return (
    <section className="metrics" aria-label="Indicadores">
      {Object.entries(data.rows[0] ?? {}).map(([name, value]) => (
        <div className="metric" key={name}>
          <span>{name}</span>
          <strong>{whole.format(value)}</strong>
          <small>{metricNotes[name]}</small>
        </div>
      ))}
    </section>
  );
}

export function DeliveryChart({ data }) {
  const max = Math.max(1, ...data.rows.map((row) => row.Entregas));
  const total = data.rows.reduce((sum, row) => sum + row.Entregas, 0);
  return (
    <section className="card trend">
      <div className="card-head">
        <div>
          <h2>{data.title}</h2>
          <p className="muted">Hora de Lima</p>
        </div>
        <p>
          <strong>{whole.format(total)}</strong>{" "}
          {total === 1 ? "entrega" : "entregas"}
        </p>
      </div>
      <ol className="trend-bars" aria-label="Entregas confirmadas por día">
        {data.rows.map((row) => (
          <li
            key={row.Día}
            aria-label={row.Día + " · " + row.Entregas + " entregas"}
          >
            <div className="bar-slot">
              <div
                className="bar-fill"
                style={{
                  height:
                    Math.max(row.Entregas ? 8 : 0, (row.Entregas / max) * 100) +
                    "%",
                }}
              >
                <span>{row.Entregas}</span>
              </div>
            </div>
            <span>{day.format(new Date(row.Día + "T12:00:00Z"))}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function DashboardHeader({ user, canView }) {
  const links = [
    ["encomiendas", "Nueva encomienda"],
    ["servicios", "Servicios"],
    ["incidencias", "Incidencias"],
  ].filter(([key]) => canView(key, user));
  return (
    <section className="dispatch-banner" aria-label="Accesos rápidos">
      <div>
        <p className="local-date" suppressHydrationWarning>
          {stamp.format(new Date())} · Lima
        </p>
        <h2>Hola, {user.nombre}</h2>
        <p>Gestiona los envíos y servicios de tu jornada.</p>
      </div>
      <div className="dispatch-links">
        {links.map(([key, label]) => (
          <Link
            key={key}
            prefetch={false}
            href={
              "/admin/" +
              key +
              (key === "encomiendas" ? "?accion=registrar" : "")
            }
          >
            {label}
            <span aria-hidden="true">↗</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
