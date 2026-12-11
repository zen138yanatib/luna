/* 404 ของหน้าสาธารณะ — ร้านที่ไม่มี / รออนุมัติ / ถูกระงับ และสินค้าที่ซ่อนอยู่ ได้หน้านี้เหมือนกันหมด */

import PublicShell, { PublicMessage } from "./PublicShell";
import { PUBLIC_TEXT } from "@/lib/publicText";
import { pageLang } from "@/lib/publicMarket";

export default async function PublicNotFound() {
  const lang = await pageLang();
  const T = PUBLIC_TEXT[lang];
  return (
    <PublicShell lang={lang} path="/">
      <PublicMessage lang={lang} title={T.notFoundTitle} body={T.notFoundBody} />
    </PublicShell>
  );
}
