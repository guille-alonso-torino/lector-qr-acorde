import { cerrarSesion } from "@/lib/auth-servidor";

export async function POST() {
  await cerrarSesion();
  return Response.json({ ok: true });
}
