import { AppError,pool } from "../../../lib/db.mjs";
import { readCatalog,saveCatalog } from "../../../lib/catalog.mjs";
import { readDocument } from "../../../lib/documents.mjs";
import { quoteShipment } from "../../../lib/quote.mjs";
import { canRun,canView,forms,parseForm,parseQuote } from "../../../lib/forms.mjs";
import { failure,json } from "../../../lib/http.mjs";
import { readDataset,readScreen } from "../../../lib/read.mjs";
import { checkOrigin,throttle } from "../../../lib/request-security.mjs";
import { session } from "../../../lib/session.mjs";
import { apply } from "../../../lib/write.mjs";

async function requireUser(request) {
  const user = await session(request);
  if (!user) throw new AppError("Inicia sesión para usar el área de operaciones.",401);
  return user;
}

export async function GET(request) {
  try {
    const user = await requireUser(request);
    const params = request.nextUrl.searchParams;
    if (params.has("documento")) return json({record:await readDocument(params.get("documento"),params.get("id"),user)});
    if (params.has("editar")) return json({record:await readCatalog(params.get("editar"),params.get("id"),user)});
    const screen = params.get("pantalla") ?? "inicio";
    if (!canView(screen,user)) throw new AppError("No tienes acceso a esta pantalla.",403);
    if (params.has("tabla")) {
      const page = Number(params.get("pagina") ?? 1);
      if (!Number.isSafeInteger(page) || page<1 || page>100000) throw new AppError("Página inválida.");
      const data = await readDataset(screen,params.get("tabla"),user,{
        page,term:params.get("q")?.slice(0,120),state:params.get("estado")?.slice(0,45),
      });
      if (!data) throw new AppError("Tabla no disponible.",404);
      return json({data});
    }
    return json({user,...await readScreen(screen,user)});
  } catch (error) { return failure(error); }
}

export async function POST(request) {
  try {
    checkOrigin(request);
    const user = await requireUser(request);
    const input = await request.json().catch(()=>null);
    const {action,values,id} = input ?? {};
    if (id !== undefined) {
      await saveCatalog(action,id,values,user);
      return json({ok:true});
    }
    if (action === "cotizar") {
      if (!canRun("registrar",user)) throw new AppError("Necesitas acceso de encomiendas.",403);
      const parsed = parseQuote(values);
      if (!parsed.success) throw new AppError("Completa el origen, el destino, el peso y las dimensiones de cada paquete.");
      const {precio,peso} = await quoteShipment(pool(),parsed.data);
      return json({result:{precio,peso}});
    }
    if (typeof action !== "string" || !Object.hasOwn(forms,action) || ["login","rastrear"].includes(action)) throw new AppError("Acción desconocida.",404);
    if (!canRun(action,user)) throw new AppError("No tienes permiso para esta operación.",403);
    const parsed = parseForm(action,values);
    if (!parsed.success) {
      const field = forms[action][1][parsed.error.issues[0]?.path[0]];
      throw new AppError(field ? "Revisa el campo «"+field.name+"»." : "Verifica los datos del formulario.");
    }
    const data = parsed.data;
    if (action === "entregar") {
      throttle("entrega:usuario:"+user.id,40,15);
      throttle("entrega:codigo:"+data.codigo.toUpperCase(),8,15);
    }
    if (action === "clave") throttle("clave:"+user.id,8,15);
    return json({ok:true,result:await apply(action,data,user)});
  } catch (error) { return failure(error); }
}
