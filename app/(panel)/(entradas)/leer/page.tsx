import { exigirPagina } from "@/lib/auth-servidor";
import Lector from "./lector";

export default async function LeerPage() {
  await exigirPagina("leer.ver");
  return <Lector />;
}
