import { AppError } from "../../../../lib/db.mjs";
import { parseForm } from "../../../../lib/forms.mjs";
import { failure,json } from "../../../../lib/http.mjs";
import { track } from "../../../../lib/read.mjs";
import { checkOrigin,throttle } from "../../../../lib/request-security.mjs";

export async function POST(request) {
  try {
    checkOrigin(request);
    const parsed = parseForm("rastrear",await request.json().catch(()=>null));
    if (!parsed.success) throw new AppError("Ingresa un código de encomienda válido.");
    throttle("rastreo:total",600,1);
    const shipment = await track(parsed.data.codigo);
    if (!shipment) throw new AppError("No encontramos una encomienda con ese código. Verifica el código que aparece en tu guía.",404);
    return json({ result:shipment });
  } catch (error) { return failure(error); }
}
