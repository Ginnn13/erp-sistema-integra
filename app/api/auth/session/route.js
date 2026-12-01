import bcrypt from "bcryptjs";
import { AppError,pool } from "../../../../lib/db.mjs";
import { parseForm } from "../../../../lib/forms.mjs";
import { failure,json } from "../../../../lib/http.mjs";
import { checkOrigin,clearThrottle,throttle } from "../../../../lib/request-security.mjs";
import { cookie,issue,maxAge } from "../../../../lib/session.mjs";

const options = { httpOnly:true,sameSite:"lax",path:"/" };
const dummy = "$2b$12$gFNCvknVlV6Fbco47Mj42uQxcYd/J96z.ryot6CZ4qEClqnRt0W6m";

export async function POST(request) {
  try {
    const secure = checkOrigin(request);
    const parsed = parseForm("login",await request.json().catch(()=>null));
    if (!parsed.success) throw new AppError("Ingresa un correo y una contraseña válidos.");
    const {correo,contrasena} = parsed.data;
    const email = correo.toLowerCase();
    throttle("login:total",80,1);
    throttle("login:" + email,8,15);
    const {rows:[account]} = await pool().query(`SELECT u.id_usuario AS id,u.contrasena
      FROM usuario u JOIN rol r USING(id_rol)
      WHERE lower(u.correo)=$1 AND u.estado='activo' AND r.estado='activo' LIMIT 1`,[email]);
    if (!await bcrypt.compare(contrasena,account?.contrasena ?? dummy) || !account) throw new AppError("Correo o contraseña incorrectos.",401);
    const response = json({ ok:true });
    response.cookies.set(cookie,issue(account.id,account.contrasena),{...options,secure,maxAge});
    clearThrottle("login:"+email);
    return response;
  } catch (error) { return failure(error); }
}

export function DELETE(request) {
  try {
    const secure = checkOrigin(request);
    const response = json({ ok:true });
    response.cookies.set(cookie,"",{...options,secure,maxAge:0});
    return response;
  } catch (error) { return failure(error); }
}
