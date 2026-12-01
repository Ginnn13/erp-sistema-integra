import { AppError } from "./db.mjs";

export function checkOrigin(request) {
  const configured = process.env.APP_ORIGIN;
  const expected = configured ? new URL(configured).origin : request.nextUrl.protocol + "//" + request.headers.get("host");
  if (request.headers.get("origin") !== expected) throw new AppError("Origen no autorizado.",403);
  return expected.startsWith("https://");
}

const limits = new Map();

export function throttle(key,max,minutes) {
  const now = Date.now();
  if (limits.size >= 10000) {
    for (const [id,entry] of limits) if (entry.until <= now) limits.delete(id);
  }
  let entry = limits.get(key);
  if (!entry || entry.until <= now) {
    if (!entry && limits.size >= 10000) throw new AppError("Demasiadas solicitudes. Intenta más tarde.",429);
    entry = { count:0,until:now + minutes*60_000 };
    limits.set(key,entry);
  }
  if (++entry.count > max) throw new AppError("Demasiados intentos. Intenta más tarde.",429);
}

export function clearThrottle(key) {
  limits.delete(key);
}
