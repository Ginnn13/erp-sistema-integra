"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Brand } from "./brand";
import { groups } from "../lib/navigation.mjs";
import {
  canRun,
  canView,
  editableForm,
  forms,
  packageFields,
  screens,
} from "../lib/forms.mjs";

import {
  DashboardHeader,
  DeliveryChart,
  Metrics,
  Table,
  request,
} from "./operations";
import { DocumentPrint, RecordPanel } from "./record-panel";

const links = Object.fromEntries(groups.flatMap((group) => group.items));
const formIntro = {
  registrar:
    "Se cobra el mayor peso de cada paquete, entre el real y el volumétrico. Guarda la clave que aparece tras el registro.",
  vender: "Selecciona una salida y elige un asiento disponible.",
};
function Form({ action, options, onSubmit, enabled, user, preset }) {
  const formId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [packages, setPackages] = useState(1);
  const [trip, setTrip] = useState("");
  const [seat, setSeat] = useState("");
  const [quote, setQuote] = useState(null);
  const [quoting, setQuoting] = useState(false);
  const quoteVersion = useRef(0);
  const selectedTrip = options.vendibles?.find(
    (option) => String(option.value) === trip,
  );
  const [title, fields] = preset ? editableForm(action) : forms[action];
  const unavailable = Object.entries(fields)
    .filter(
      ([key, field]) =>
        field.items &&
        !field.optional &&
        !options[field.items]?.length &&
        !preset?.[key],
    )
    .map(([, field]) => field);
  const blocked = !enabled || unavailable.length > 0;
  function formValues(form) {
    const values = Object.fromEntries(new FormData(form));
    if (action === "registrar" && packages > 1) {
      values.adicionales = Array.from({ length: packages - 1 }, (_, index) =>
        Object.fromEntries(
          Object.keys(packageFields).map((key) => [
            key,
            values["paquete-" + index + "-" + key],
          ]),
        ),
      );
    }
    return values;
  }

  function clearQuote() {
    quoteVersion.current++;
    setQuote(null);
  }

  async function estimate(form) {
    const version = quoteVersion.current;
    setQuoting(true);
    setError("");
    try {
      const { result } = await request("/api/erp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cotizar", values: formValues(form) }),
      });
      if (version === quoteVersion.current) setQuote(result);
    } catch (exception) {
      if (version === quoteVersion.current) setError(exception.message);
    } finally {
      setQuoting(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (busy || blocked || !form.reportValidity()) return;
    setBusy(true);
    setError("");
    try {
      await onSubmit(action, formValues(form));
      clearQuote();
      form.reset();
      setPackages(1);
      setTrip("");
      setSeat("");
    } catch (exception) {
      setError(exception.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="form"
      onSubmit={submit}
      onChange={action === "registrar" ? clearQuote : undefined}
    >
      {formIntro[action] && <p className="muted">{formIntro[action]}</p>}
      <fieldset disabled={busy || !enabled}>
        <div className="fields">
          {Object.entries(fields)
            .filter(
              ([key]) =>
                action !== "registrar" || !Object.hasOwn(packageFields, key),
            )
            .map(([key, field]) => {
              const choices = field.choices
                ?.filter(
                  (choice) =>
                    !(
                      action === "transicion" &&
                      user?.rol === "Conductor" &&
                      choice[0] === "cancelado"
                    ),
                )
                .map((choice) =>
                  Array.isArray(choice)
                    ? { value: choice[0], label: choice[1] }
                    : { value: choice, label: choice },
                );
              const entries = choices ?? options[field.items] ?? [];
              const initial = preset?.[key] ?? "";
              const showCurrent =
                initial &&
                !entries.some((entry) => String(entry.value) === initial);
              const labelId = formId + "-" + key;
              const props = {
                name: key,
                required: !field.optional,
                "aria-labelledby": labelId,
              };
              if (action === "vender" && key === "servicio")
                props.onChange = (event) => {
                  setTrip(event.target.value);
                  setSeat("");
                };
              return (
                <label key={key}>
                  <span>
                    <span id={labelId}>{field.name}</span>
                    {field.optional && <small>Opcional</small>}
                  </span>
                  {field.choices || field.items ? (
                    <select {...props} defaultValue={initial}>
                      <option value="">
                        {field.optional
                          ? "Sin seleccionar"
                          : "Selecciona una opción"}
                      </option>
                      {showCurrent && (
                        <option value={initial}>
                          Registro actual · {initial}
                        </option>
                      )}
                      {entries.map((entry) => (
                        <option key={entry.value} value={entry.value}>
                          {entry.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      {...props}
                      defaultValue={
                        action === "vender" && key === "asiento"
                          ? undefined
                          : initial
                      }
                      type={field.type ?? "text"}
                      maxLength={
                        field.type === "number" ? undefined : field.max
                      }
                      minLength={
                        field.type === "password" ? field.min : undefined
                      }
                      min={field.type === "number" ? field.min : undefined}
                      max={
                        field.type === "number"
                          ? key === "asiento" && selectedTrip
                            ? selectedTrip.asientos
                            : field.max
                          : undefined
                      }
                      step={field.step}
                      {...(action === "vender" && key === "asiento"
                        ? {
                            value: seat,
                            onChange: (event) => setSeat(event.target.value),
                          }
                        : {})}
                      pattern={field.pattern
                        ?.replace(/[()]/g, "\\$&")
                        .replace(/-(?=\])/g, "\\-")}
                      autoComplete={
                        field.type === "password"
                          ? action === "login" || key === "anterior"
                            ? "current-password"
                            : "new-password"
                          : undefined
                      }
                    />
                  )}
                </label>
              );
            })}
        </div>
        {action === "vender" && selectedTrip && selectedTrip.asientos <= 80 && (
          <fieldset className="packages">
            <legend>Asientos del servicio</legend>
            <div className="seat-map">
              {Array.from({ length: selectedTrip.asientos }, (_, index) => {
                const number = String(index + 1);
                return (
                  <button
                    key={number}
                    type="button"
                    aria-label={"Asiento " + number}
                    aria-pressed={seat === number}
                    disabled={selectedTrip.ocupados.includes(number)}
                    onClick={() => setSeat(number)}
                  >
                    {number}
                  </button>
                );
              })}
            </div>
            <p className="muted">
              Los asientos deshabilitados ya están ocupados.
            </p>
          </fieldset>
        )}
        {action === "registrar" && (
          <>
            {Array.from({ length: packages }, (_, index) => (
              <fieldset className="packages" key={index}>
                <legend>Paquete {index + 1}</legend>
                <div className="fields">
                  {Object.entries(packageFields).map(([key, field]) => (
                    <label key={key}>
                      <span>{field.name}</span>
                      <input
                        name={
                          index === 0
                            ? key
                            : "paquete-" + (index - 1) + "-" + key
                        }
                        required
                        type={field.type ?? "text"}
                        min={field.min}
                        max={field.type === "number" ? field.max : undefined}
                        maxLength={
                          field.type === "number" ? undefined : field.max
                        }
                        step={field.step}
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <div className="package-actions">
              <button
                type="button"
                className="secondary"
                disabled={packages >= 20}
                onClick={() => {
                  clearQuote();
                  setPackages((count) => count + 1);
                }}
              >
                Agregar paquete
              </button>
              {packages > 1 && (
                <button
                  type="button"
                  className="plain"
                  onClick={() => {
                    clearQuote();
                    setPackages((count) => count - 1);
                  }}
                >
                  Quitar el último
                </button>
              )}
            </div>
          </>
        )}
        {unavailable.length > 0 && enabled && (
          <p className="muted">
            Completa los catálogos para{" "}
            {unavailable.map((field) => field.name.toLowerCase()).join(", ")}.
          </p>
        )}
        {quote && (
          <div className="quote" role="status">
            <div>
              <strong>S/ {quote.precio}</strong>
              <span>{quote.peso} kg facturables</span>
            </div>
          </div>
        )}
        <div className="form-actions">
          {action === "registrar" && (
            <button
              type="button"
              className="secondary"
              disabled={quoting || blocked}
              onClick={(event) => estimate(event.currentTarget.form)}
            >
              {quoting ? "Calculando…" : "Calcular tarifa"}
            </button>
          )}
          <button className="primary" disabled={busy || blocked}>
            {busy ? "Procesando…" : title}
          </button>
        </div>
      </fieldset>
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function exportData(datasets) {
  const quote = (value) =>
    '"' + String(value ?? "").replaceAll('"', '""') + '"';
  const rows = datasets.flatMap((data) => [
    [data.title],
    data.columns,
    ...data.rows.map((row) => data.columns.map((key) => row[key])),
    [],
  ]);
  const url = URL.createObjectURL(
    new Blob(
      ["\uFEFF", rows.map((row) => row.map(quote).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "integra-indicadores.csv";
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Result({ result, clear }) {
  if (!result) return null;
  const value = result.value;
  return (
    <section className="card result" aria-label="Resultado">
      <div className="card-head">
        <h2>Operación confirmada</h2>
        <button className="plain" onClick={clear}>
          Cerrar
        </button>
      </div>
      <div className="receipt">
        {value.codigo && (
          <div>
            <span>Código</span>
            <strong>{value.codigo}</strong>
          </div>
        )}
        {value.clave && (
          <div>
            <span>Clave de entrega</span>
            <strong>{value.clave}</strong>
          </div>
        )}
        {value.monto !== undefined && (
          <div>
            <span>Importe</span>
            <strong>S/ {value.monto}</strong>
          </div>
        )}
        {value.numero && (
          <div>
            <span>Número</span>
            <strong>{value.numero}</strong>
          </div>
        )}
        {value.archivo && <a href={value.archivo}>Descargar manifiesto CSV</a>}
      </div>
    </section>
  );
}

export default function Integra({ screen, initialData, initialAction }) {
  const [menu, setMenu] = useState(false);
  const menuButton = useRef(null);
  const closeButton = useRef(null);
  const [updated, setUpdated] = useState(null);
  const current = updated ?? initialData;
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [toast, setToast] = useState("");
  const [result, setResult] = useState(null);
  const [actionKey, setActionKey] = useState(null);
  const requestedAction = actionKey ?? initialAction;
  const [panel, setPanel] = useState(null);
  const [panelRecord, setPanelRecord] = useState(null);
  const [panelError, setPanelError] = useState("");
  const screenInfo = screens[screen];
  const user = current.user;
  const available = (screenInfo?.[2] ?? []).filter((action) =>
    canRun(action, user),
  );
  const action = available.includes(requestedAction) ? requestedAction : null;
  const activeGroup = groups.find((group) =>
    group.items.some(([id]) => id === screen),
  );

  useEffect(() => {
    setUpdated(null);
    const controller = new AbortController();
    request("/api/erp?pantalla=" + screen, { signal: controller.signal })
      .then((data) => {
        setUpdated(data);
        setError("");
      })
      .catch((error) => {
        if (error.name !== "AbortError") setError(error.message);
      });
    return () => controller.abort();
  }, [screen, refresh]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 3800);
    return () => clearTimeout(timer);
  }, [toast]);
  function closeMenu() {
    setMenu(false);
    menuButton.current?.focus();
  }
  useEffect(() => {
    if (!menu) return;
    closeButton.current?.focus();
    function close(event) {
      if (event.key === "Escape") closeMenu();
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [menu]);

  useEffect(() => {
    if (!panel) return;
    const controller = new AbortController();
    const params = new URLSearchParams({
      [panel.kind]: panel.action,
      id: panel.id,
    });
    request("/api/erp?" + params, { signal: controller.signal })
      .then(({ record }) => setPanelRecord(record))
      .catch((exception) => {
        if (exception.name !== "AbortError") setPanelError(exception.message);
      });
    return () => controller.abort();
  }, [panel]);

  function openPanel(kind, action, id) {
    setPanelRecord(null);
    setPanelError("");
    setPanel({ kind, action, id });
  }

  async function save(action, values) {
    await request("/api/erp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, values, id: panel.id }),
    });
    setPanel(null);
    setRefresh((count) => count + 1);
    setToast("Ficha actualizada");
  }

  async function logout() {
    await request("/api/auth/session", { method: "DELETE" });
    window.location.assign("/login");
  }

  async function submit(action, values) {
    const body = await request("/api/erp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, values }),
    });
    setResult(body.result ? { value: body.result } : null);
    if (action === "clave") {
      window.location.assign("/login");
      return;
    }
    setRefresh((count) => count + 1);
    setToast("Operación guardada");
  }
  return (
    <div className="shell">
      {menu && <div className="shade" aria-hidden="true" onClick={closeMenu} />}
      <aside className={"sidebar" + (menu ? " open" : "")} id="sidebar">
        <button className="drawer-close" ref={closeButton} onClick={closeMenu}>
          Cerrar navegación
        </button>
        <Brand href="/admin" onClick={() => setMenu(false)} />
        <nav aria-label="Módulos">
          <Link
            href="/admin"
            prefetch={false}
            className={screen === "inicio" ? "active" : ""}
            aria-current={screen === "inicio" ? "page" : undefined}
            onClick={() => setMenu(false)}
          >
            Panel general
          </Link>
          {groups.map((group) => {
            const items = group.items.filter(([id]) => canView(id, user));
            return (
              items.length > 0 && (
                <div className="nav-group" key={group.id}>
                  <h2>
                    <span>{group.id}</span>
                    {group.title}
                  </h2>
                  {items.map(([id, name]) => (
                    <Link
                      href={"/admin/" + id}
                      prefetch={false}
                      aria-current={screen === id ? "page" : undefined}
                      className={screen === id ? "active" : ""}
                      key={id}
                      onClick={() => setMenu(false)}
                    >
                      {name}
                    </Link>
                  ))}
                </div>
              )
            );
          })}
        </nav>
        {user && (
          <div className="account">
            <strong>
              {user.nombre} {user.apellido}
            </strong>
            <span>{user.rol}</span>
            <button
              className="plain"
              onClick={() =>
                logout().catch((exception) => setToast(exception.message))
              }
            >
              Cerrar sesión
            </button>
          </div>
        )}
      </aside>
      <main>
        <header className="top">
          <button
            className="menu-button"
            ref={menuButton}
            onClick={() => setMenu(!menu)}
            aria-expanded={menu}
            aria-controls="sidebar"
          >
            <span aria-hidden="true">☰</span> Menú
          </button>
          <span>{activeGroup?.title ?? "Centro de operaciones"}</span>
          <Link href="/">
            Sitio público <span aria-hidden="true">↗</span>
          </Link>
        </header>
        <div className="content">
          <div className="hero">
            <div>
              <h1>{screen === "inicio" ? "Panel general" : links[screen]}</h1>
              <p>
                {screenInfo?.[0] ??
                  "Consulta la actividad de transporte y encomiendas."}
              </p>
            </div>
            {screen === "analitica" && (
              <button
                className="secondary"
                onClick={() => exportData(current.datasets)}
              >
                Descargar CSV
              </button>
            )}
          </div>
          {error && (
            <div className="error-card" role="alert">
              {error}{" "}
              <button
                className="plain"
                onClick={() => setRefresh((n) => n + 1)}
              >
                Reintentar
              </button>
            </div>
          )}
          {screen === "inicio" && (
            <DashboardHeader user={user} canView={canView} />
          )}
          <Result result={result} clear={() => setResult(null)} />
          {available.length > 0 && (
            <section className="action-area">
              <div
                className="action-menu"
                role="group"
                aria-label="Operaciones disponibles"
              >
                {available.map((id) => (
                  <button
                    type="button"
                    key={id}
                    className={action === id ? "selected" : ""}
                    aria-pressed={action === id}
                    onClick={() => setActionKey(action === id ? "" : id)}
                  >
                    {forms[id][0]}
                  </button>
                ))}
              </div>
              {action && (
                <div className="card action-card">
                  <div className="card-head">
                    <h2>{forms[action][0]}</h2>
                    <button
                      type="button"
                      className="plain"
                      onClick={() => setActionKey("")}
                    >
                      Cerrar formulario
                    </button>
                  </div>
                  <Form
                    key={screen + action}
                    action={action}
                    options={current.options}
                    onSubmit={submit}
                    enabled
                    user={user}
                  />
                </div>
              )}
            </section>
          )}
          <div className={screen === "inicio" ? "dashboard-tables" : ""}>
            {current.datasets.map((data) =>
              data.key === "indicadores" ? (
                <Metrics key={data.key} data={data} />
              ) : data.key === "actividad" ? (
                <DeliveryChart key={data.key} data={data} />
              ) : (
                <Table
                  key={data.key}
                  data={data}
                  screen={screen}
                  readOnly={screen === "inicio"}
                  canEdit={(action) => canRun(action, user)}
                  onEdit={(action, id) => openPanel("editar", action, id)}
                  onDocument={(type, id) => openPanel("documento", type, id)}
                />
              ),
            )}
          </div>
        </div>
      </main>
      {panel && (
        <RecordPanel
          title={panel.kind === "editar" ? "Editar ficha" : "Documento"}
          print={panel.kind === "documento"}
          onClose={() => setPanel(null)}
        >
          {panelError ? (
            <p className="inline-error" role="alert">
              {panelError}
            </p>
          ) : !panelRecord ? (
            <p className="muted" role="status">
              Cargando…
            </p>
          ) : panel.kind === "editar" ? (
            <Form
              action={panel.action}
              options={current.options}
              preset={panelRecord}
              onSubmit={save}
              enabled
              user={user}
            />
          ) : (
            <DocumentPrint record={panelRecord} />
          )}
        </RecordPanel>
      )}
      <div
        className={toast ? "toast visible" : "toast"}
        role="status"
        aria-live="polite"
      >
        {toast}
      </div>
    </div>
  );
}
