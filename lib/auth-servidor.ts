import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cookieValida } from "./auth";
import { COOKIE_SESION } from "./config";

/** Segunda barrera (además del proxy) para páginas que leen datos. */
export async function exigirSesionPagina() {
  const store = await cookies();
  if (!(await cookieValida(store.get(COOKIE_SESION)?.value))) redirect("/login");
}
