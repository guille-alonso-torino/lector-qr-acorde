import { redirect } from "next/navigation";
import { sesionActual } from "@/lib/auth-servidor";
import { inicioDeRol } from "@/lib/permisos";
import { hayUsuarios } from "@/lib/usuarios";
import FormLogin from "./form-login";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const sesion = await sesionActual();
  if (sesion) redirect(inicioDeRol(sesion.rol));
  // Primera vez: todavía no hay usuarios, hay que crear el administrador.
  if (!(await hayUsuarios())) redirect("/configurar");
  return <FormLogin />;
}
