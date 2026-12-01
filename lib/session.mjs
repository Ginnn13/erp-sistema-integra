import { createHmac,timingSafeEqual } from "node:crypto";
import { AppError,pool } from "./db.mjs";

export const cookie = "integra_session";
export const maxAge = 8*60*60;

function signature(value) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new AppError("El acceso privado requiere configuración de sesión.",503);
  return createHmac("sha256",secret).update(value).digest("base64url");
}

function sameSignature(a,b) {
  return timingSafeEqual(Buffer.from(a),Buffer.from(b));
}

export function issue(id,passwordHash) {
  const value = id + "." + (Date.now() + maxAge*1000) + "." + signature(passwordHash);
  return value + "." + signature(value);
}

export async function userForToken(token) {
  if (!token || !/^\d{1,10}\.\d{13}\.[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [id,expires,fingerprint,mac] = token.split(".");
  if (Number(id)>2147483647 || Number(expires)<=Date.now()) return null;
  if (!sameSignature(mac,signature(id+"."+expires+"."+fingerprint))) return null;
  const {rows:[record]} = await pool().query(
    "SELECT u.id_usuario AS id,u.nombre,u.apellido,u.correo,u.contrasena,r.nombre AS rol " +
    "FROM usuario u JOIN rol r USING(id_rol) WHERE u.id_usuario=$1 AND u.estado='activo' AND r.estado='activo'",[id],
  );
  if (!record || !sameSignature(fingerprint,signature(record.contrasena))) return null;
  const {id:accountId,nombre,apellido,correo,rol} = record;
  return {id:accountId,nombre,apellido,correo,rol};
}

export function session(request) {
  return userForToken(request.cookies.get(cookie)?.value);
}
