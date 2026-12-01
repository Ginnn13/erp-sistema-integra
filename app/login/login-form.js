"use client";

import { useState } from "react";

export default function LoginForm() {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [show,setShow] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/session",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(values)});
      if (!response.ok) throw new Error((await response.json().catch(()=>null))?.error ?? "No se pudo iniciar sesión.");
      window.location.assign("/admin");
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }
  return <form className="login-fields" onSubmit={submit}>
    <label htmlFor="login-email">Correo</label>
    <input id="login-email" type="email" name="correo" autoComplete="username" required maxLength={100} />
    <label htmlFor="login-password">Contraseña</label>
    <div className="password-field">
      <input id="login-password" type={show ? "text" : "password"} name="contrasena" autoComplete="current-password" required maxLength={72}/>
      <button type="button" className="table-action" aria-controls="login-password" onClick={()=>setShow(value=>!value)}>{show?"Ocultar":"Mostrar"}</button>
    </div>
    {error && <p className="inline-error" role="alert">{error}</p>}
    <button className="primary" disabled={busy}>{busy?"Ingresando…":"Iniciar sesión"}</button>
  </form>;
}
