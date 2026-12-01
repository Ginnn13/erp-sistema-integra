import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "../lib/db.mjs";

const input = z.tuple([
  z.email().max(100), z.string().regex(/^\d{8}$/), z.string().trim().min(1).max(100),
  z.string().trim().min(1).max(100), z.enum(["Administrador", "Vendedor", "Conductor"]),
]).safeParse(process.argv.slice(2));
const password = process.env.INTEGRA_PASSWORD;

if (!input.success || !password || password.length < 8 || Buffer.byteLength(password) > 72) {
  console.error('Uso: npm run usuario -- correo DNI "Nombre" "Apellido" "Administrador"');
  console.error("Define INTEGRA_PASSWORD con un valor de 8 caracteres a 72 bytes.");
  process.exitCode = 1;
} else {
  try {
    const [correo, dni, nombre, apellido, rol] = input.data;
    const result = await pool().query(
      `INSERT INTO usuario (correo, dni, nombre, apellido, id_rol, contrasena)
       SELECT $1, $2, $3, $4, id_rol, $6 FROM rol WHERE nombre = $5 AND estado = 'activo'`,
      [correo.toLowerCase(), dni, nombre, apellido, rol, await bcrypt.hash(password, 12)],
    );
    if (!result.rowCount) throw Error("El rol no existe o está inactivo.");
    console.log("Usuario creado.");
  } catch (error) {
    console.error(error.code === "23505" ? "El correo o DNI ya está registrado." : "No se pudo crear el usuario. Revisa la conexión, el esquema y el rol.");
    process.exitCode = 1;
  } finally {
    if (globalThis.integraPool) await globalThis.integraPool.end();
  }
}
