"use client";

/* Lab 2 + 3 + 8 — ร้านของฉัน
   ยังไม่มีร้าน → ฟอร์มสมัคร · รออนุมัติ/ถูกปฏิเสธ → สถานะ (+ ส่งใหม่)
   อนุมัติแล้ว → ภาพรวม · สินค้า · ออเดอร์ · ถอนเงิน · ตั้งค่าร้าน */

import { useCallback, useEffect, useRef, useState } from "react";
import { market, uploadImage } from "@/lib/marketApi";
import { errorText } from "@/lib/marketText";
import { useApp } from "@/context/AppContext";
import { useAiModel } from "@/context/ConfigContext";
import { categoryLabel, useMarket, useMarketText } from "@/context/MarketContext";
import { ShopOrders } from "./OrdersView";
import { SellerReviews, useReviewText } from "./Reviews";
import { CircleDollarSign, Clock, Hourglass, Package, PackageOpen, Pencil, Plus, TriangleAlert, Truck, Wallet, CircleCheck, ImagePlus, Sparkles, X } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  ConfirmButton,
  Empty,
  Field,
  Input,
  Loading,
  Notice,
  ProductImage,
  Select,
  Stat,
  Tabs,
  Textarea,
  Tokens,
  fmtDate,
} from "./ui";
import { IconButton } from "../ui/kit";

function CategorySelect({ value, onChange }) {
  const { meta } = useMarket();
  const { lang } = useMarketText();
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">—</option>
      {meta?.categories?.map((c) => (
        <option key={c.key} value={c.key}>
          {categoryLabel(meta, c.key, lang)}
        </option>
      ))}
    </Select>
  );
}

// ---------------------------------------------------------------- Lab 2
function ApplyForm({ shop }) {
  const { refreshMe } = useMarket();
  const { m, lang } = useMarketText();
  const [f, setF] = useState({ name: shop?.name || "", description: shop?.description || "", category: shop?.category || "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const r = await market.applyShop(f);
    setBusy(false);
    if (r.ok) refreshMe();
    else setErr(errorText(lang, r));
  }

  return (
    <Card className="mx-auto flex w-full max-w-[520px] flex-col gap-3 p-5 text-left">
      <h2 className="font-display text-h2 text-ink">{m.becomeSeller}</h2>
      <p className="text-sm2 text-ink-soft">{m.becomeSellerHint}</p>
      {shop?.status === "rejected" && (
        <Notice type="error">
          {m.shopStatus.rejected}
          {shop.statusReason && ` ${m.reason}: ${shop.statusReason}`}
        </Notice>
      )}
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field label={m.shopName}>
          <Input value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        </Field>
        <Field label={m.category}>
          <CategorySelect value={f.category} onChange={(category) => setF({ ...f, category })} />
        </Field>
        <Field label={m.shopDesc}>
          <Textarea value={f.description} maxLength={1000} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <Notice type="error">{err}</Notice>
        <Button type="submit" variant="primary" disabled={busy || !f.name || !f.category} className="self-end">
          {shop ? m.resubmit : m.apply}
        </Button>
      </form>
    </Card>
  );
}

// ---------------------------------------------------------------- Lab 3
const EMPTY = { type: "product", title: "", category: "", price: "", stock: "", weightG: "", description: "", images: [], status: "draft", variants: [] };
const numOrEmpty = (v) => (v === null || v === undefined ? "" : String(v));

// ตัวเลือกสินค้า (Lab 14): แต่ละแถว = ชื่อ / ราคา / สต็อก / น้ำหนัก
function VariantsEditor({ rows, onChange, isProduct }) {
  const { m } = useMarketText();
  const set = (i, k) => (e) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: e.target.value } : r)));
  return (
    <div className="flex flex-col gap-2 rounded-[14px] border border-line bg-raised/70 p-3 sm:col-span-2">
      <div>
        <span className="font-display text-[.98rem] text-ink">{m.variantsTitle}</span>
        <p className="text-caption text-ink-soft">{m.variantsHint}</p>
      </div>
      {rows.map((r, i) => (
        <div key={r.id || `new-${i}`} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]">
          <Field label={m.variantName} className="col-span-2 sm:col-span-1">
            <Input value={r.name} maxLength={40} onChange={set(i, "name")} />
          </Field>
          <Field label={m.price}>
            <Input type="number" min="1" step="1" inputMode="numeric" value={r.price} onChange={set(i, "price")} />
          </Field>
          <Field label={m.stock}>
            <Input type="number" min="0" step="1" inputMode="numeric" placeholder="∞" value={r.stock} onChange={set(i, "stock")} />
          </Field>
          {isProduct && (
            <Field label={m.weight}>
              <Input type="number" min="1" step="1" inputMode="numeric" value={r.weightG} onChange={set(i, "weightG")} />
            </Field>
          )}
          <Button variant="ghost" className="mb-0.5 px-2" aria-label={m.remove} onClick={() => onChange(rows.filter((_, j) => j !== i))}>
            ✕
          </Button>
        </div>
      ))}
      {rows.length < 20 && (
        <Button className="self-start" onClick={() => onChange([...rows, { name: "", price: "", stock: "", weightG: "" }])}>
          {m.addVariant}
        </Button>
      )}
    </div>
  );
}

// ✨ AI ช่วยเขียนคำอธิบาย — ใช้ชื่อ/ประเภท/หมวด + ข้อมูลสำคัญที่ผู้ขายให้ (ไม่แต่งข้อเท็จจริงเพิ่ม)
function AiWriter({ form, onWritten }) {
  const { m, lang } = useMarketText();
  const { model: aiModel } = useAiModel();
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function write() {
    if (form.title.trim().length < 2) return setErr(m.aiNeedTitle);
    setBusy(true);
    setErr("");
    const r = await market.aiDescribe({ title: form.title, type: form.type, category: form.category, notes, lang, model: aiModel });
    setBusy(false);
    if (r.ok) {
      onWritten(r.data.description);
      setOpen(false);
    } else setErr(errorText(lang, r));
  }

  if (!open)
    return (
      <div className="sm:col-span-2">
        <Button size="sm" icon={Sparkles} onClick={() => setOpen(true)}>
          {m.aiWrite.replace(/^[^\p{L}]+/u, "")}
        </Button>
      </div>
    );

  return (
    <div className="flex flex-col gap-2 rounded-[14px] border border-gold/60 bg-raised/70 p-3 sm:col-span-2">
      <Field label={m.aiNotes} hint={m.aiNotesHint}>
        <Textarea rows={2} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <Notice type="error">{err}</Notice>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => setOpen(false)}>
          {m.cancel}
        </Button>
        <Button variant="primary" disabled={busy} onClick={write}>
          {busy ? m.aiWriting : m.aiWrite}
        </Button>
      </div>
    </div>
  );
}

function ProductForm({ product, onDone, onCancel, maxImages = 8 }) {
  const { m, lang } = useMarketText();
  const [f, setF] = useState(
    product
      ? {
          ...product,
          price: String(product.price),
          stock: numOrEmpty(product.stock),
          weightG: numOrEmpty(product.weightG),
          variants: (product.variants || []).map((v) => ({ id: v.id, name: v.name, price: String(v.price), stock: numOrEmpty(v.stock), weightG: numOrEmpty(v.weightG) })),
        }
      : EMPTY
  );
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const removed = product?.status === "removed";

  async function addPhotos(e) {
    const files = [...e.target.files].slice(0, maxImages - f.images.length);
    e.target.value = "";
    setUploading(true);
    setErr("");
    for (const file of files) {
      const r = await uploadImage(file);
      if (r.ok) setF((s) => ({ ...s, images: [...s.images, r.data.path] }));
      else setErr(errorText(lang, r));
    }
    setUploading(false);
  }

  async function save(e) {
    e.preventDefault();
    setErr("");
    const toNum = (v) => (v === "" || v === null || v === undefined ? null : Number(v));
    const variants = f.variants.map((v) => ({ ...(v.id ? { id: v.id } : {}), name: v.name, price: Number(v.price), stock: toNum(v.stock), weightG: toNum(v.weightG) }));
    // มีตัวเลือก → ราคาสินค้าใช้ราคาต่ำสุดของตัวเลือก (เซิร์ฟเวอร์คำนวณซ้ำเองอีกที)
    const price = variants.length ? Math.min(...variants.map((v) => v.price)) : Number(f.price);
    const body = {
      type: f.type,
      title: f.title,
      category: f.category,
      price,
      stock: variants.length ? null : toNum(f.stock),
      weightG: f.type === "product" ? toNum(f.weightG) : null,
      description: f.description,
      images: f.images,
      status: f.status,
      variants,
    };
    setBusy(true);
    const r = product ? await market.updateProduct(product.id, body) : await market.createProduct(body);
    setBusy(false);
    if (r.ok) onDone();
    else setErr(errorText(lang, r));
  }

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <Card className="p-4 text-left">
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
        <h3 className="font-display text-h2 text-ink sm:col-span-2">{product ? m.editProduct : m.newProduct.replace("+ ", "")}</h3>
        {removed && (
          <div className="sm:col-span-2">
            <Notice type="error">{m.pStatus.removed}</Notice>
          </div>
        )}
        <Field label={m.productTitle} className="sm:col-span-2">
          <Input value={f.title} maxLength={120} onChange={set("title")} required />
        </Field>
        <Field label={m.allTypes}>
          <Select value={f.type} onChange={set("type")}>
            <option value="product">{m.type.product}</option>
            <option value="service">{m.type.service}</option>
          </Select>
        </Field>
        <Field label={m.category}>
          <CategorySelect value={f.category} onChange={(category) => setF({ ...f, category })} />
        </Field>
        {f.variants.length === 0 && (
          <>
            <Field label={m.price}>
              <Input type="number" min="1" step="1" inputMode="numeric" value={f.price} onChange={set("price")} required />
            </Field>
            <Field label={m.stock} hint={m.stockHint}>
              <Input type="number" min="0" step="1" inputMode="numeric" value={f.stock} onChange={set("stock")} />
            </Field>
          </>
        )}
        {f.type === "product" && (
          <Field label={m.weight} hint={m.weightHint}>
            <Input type="number" min="1" step="1" inputMode="numeric" value={f.weightG} onChange={set("weightG")} />
          </Field>
        )}
        <VariantsEditor rows={f.variants} isProduct={f.type === "product"} onChange={(variants) => setF((s) => ({ ...s, variants }))} />
        <AiWriter form={f} onWritten={(description) => setF((s) => ({ ...s, description }))} />
        <Field label={m.productDesc} className="sm:col-span-2">
          <Textarea rows={6} value={f.description} maxLength={5000} onChange={set("description")} />
        </Field>

        <div className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-sm2 text-ink-soft">{m.images}</span>
          <div className="flex flex-wrap gap-2">
            {f.images.map((src, i) => (
              <div key={src} className="relative">
                <ProductImage src={src} alt="" className="h-20 w-20 rounded-[14px] border border-line" />
                <button
                  type="button"
                  aria-label={m.remove}
                  onClick={() => setF({ ...f, images: f.images.filter((_, j) => j !== i) })}
                  className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-raised text-ink shadow-e2 outline-none hover:text-rev"
                >
                  <X aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.2} />
                </button>
              </div>
            ))}
            {f.images.length < maxImages && (
              <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-[14px] border-2 border-dashed border-line-strong text-center text-caption text-ink-soft transition-colors focus-within:border-[#4f46e5] hover:bg-hover">
                <ImagePlus aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
                {uploading ? m.uploading : m.addPhoto}
                <input type="file" accept="image/png,image/jpeg,image/webp" multiple className="sr-only" onChange={addPhotos} disabled={uploading} />
              </label>
            )}
          </div>
        </div>

        {!removed && (
          <Field label={m.statusLabel}>
            <Select value={f.status} onChange={set("status")}>
              {["draft", "active", "hidden"].map((s) => (
                <option key={s} value={s}>
                  {m.pStatus[s]}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <div className="sm:col-span-2">
          <Notice type="error">{err}</Notice>
        </div>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button variant="ghost" onClick={onCancel}>
            {m.cancel}
          </Button>
          <Button type="submit" variant="primary" disabled={busy || uploading || removed}>
            {m.save}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function Products() {
  const { meta } = useMarket();
  const { m, lang } = useMarketText();
  const [list, setList] = useState(null);
  const [editing, setEditing] = useState(null); // null | "new" | product
  const [err, setErr] = useState("");

  // ผลที่มาช้ากว่าคำขอล่าสุด (หรือมาหลังออกจากหน้า) จะถูกทิ้ง
  const seq = useRef(0);
  const load = useCallback(async () => {
    const mine = ++seq.current;
    const r = await market.sellerProducts();
    if (mine !== seq.current) return;
    if (r.ok) setList(r.data.products);
    else setErr(errorText(lang, r));
  }, [lang]);
  useEffect(() => {
    load();
    const counter = seq; // ตัวนับคำขอ (ref object) — คัดลอกไว้ใช้ตอน cleanup
    return () => {
      counter.current++; // ออกจากหน้า → ผลที่ค้างอยู่ใช้ไม่ได้แล้ว
    };
  }, [load]);

  async function remove(p) {
    const r = await market.deleteProduct(p.id);
    if (r.ok) load();
    else setErr(errorText(lang, r));
  }

  if (editing)
    return (
      <ProductForm
        product={editing === "new" ? null : editing}
        maxImages={meta?.limits?.images || 8}
        onCancel={() => setEditing(null)}
        onDone={() => {
          setEditing(null);
          load();
        }}
      />
    );

  return (
    <div className="flex flex-col gap-3">
      <Button variant="primary" icon={Plus} className="self-start" onClick={() => setEditing("new")}>
        {m.newProduct.replace(/^\+\s*/, "")}
      </Button>
      <Notice type="error">{err}</Notice>
      {!list ? (
        <Loading text={m.loading} />
      ) : !list.length ? (
        <Empty icon={Package}>{m.noProducts}</Empty>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.map((p) => (
            <li key={p.id}>
              <Card className="flex items-center gap-3 p-3 text-left">
                <ProductImage src={p.images[0]} alt="" className="h-14 w-14 flex-none rounded-[14px]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-ink">{p.title}</p>
                  <div className="flex flex-wrap items-center gap-2 text-caption text-ink-soft">
                    <Badge status={p.status}>{m.pStatus[p.status]}</Badge>
                    <Tokens n={p.price} />
                    <span>{p.stock === null ? "∞" : m.inStock(p.stock)}</span>
                    {p.soldCount > 0 && <span>{m.sold(p.soldCount)}</span>}
                  </div>
                </div>
                <IconButton icon={Pencil} label={m.editProduct} variant="secondary" onClick={() => setEditing(p)} />
                {p.soldCount === 0 && (
                  <ConfirmButton variant="danger" confirmText={m.confirmAction} onConfirm={() => remove(p)}>
                    {m.delete}
                  </ConfirmButton>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Lab 8
function Overview({ summary, goTab }) {
  const { m } = useMarketText();
  const c = summary.counts;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2.5">
        <Stat icon={Wallet} label={m.shopBalance} value={<Tokens n={summary.shop.balance} />} tone="text-ok" />
        <Stat icon={Clock} label={m.pendingEscrow} value={<Tokens n={summary.pendingEscrow} />} />
        <Stat icon={CircleDollarSign} label={m.totalEarned} value={<Tokens n={summary.totalEarned} />} />
      </div>
      <button type="button" onClick={() => goTab("orders")} className="flex flex-wrap gap-2.5 rounded-[22px] text-left outline-none">
        <Stat icon={PackageOpen} label={m.toAccept} value={c.toAccept} tone={c.toAccept ? "text-[#7c4ddf] dark:text-[#c4b5fd]" : "text-ink"} />
        <Stat icon={Truck} label={m.inProgress} value={c.inProgress} />
        <Stat icon={Package} label={m.awaitingBuyer} value={c.awaitingBuyer} />
        <Stat icon={TriangleAlert} label={m.disputed} value={c.disputed} tone={c.disputed ? "text-rev" : "text-ink"} />
        <Stat icon={CircleCheck} label={m.completed} value={c.completed} />
      </button>
      <Notice>{m.commission(summary.commissionRate)}</Notice>
    </div>
  );
}

function Payouts({ summary, reload }) {
  const { meta } = useMarket();
  const { m, lang } = useMarketText();
  const [amount, setAmount] = useState("");
  const [err, setErr] = useState("");
  const min = meta?.limits?.payout?.[0] || 100;

  async function request() {
    setErr("");
    const r = await market.requestPayout(Number(amount));
    if (r.ok) {
      setAmount("");
      reload();
    } else setErr(errorText(lang, r));
  }

  return (
    <div className="flex flex-col gap-3 text-left">
      <Card className="flex flex-col gap-3 p-5">
        <p className="text-ink-soft">
          {m.shopBalance}: <Tokens n={summary.shop.balance} className="font-display text-h2 text-ok" />
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <Field label={m.amount} hint={m.payoutMin(min)} className="w-40">
            <Input type="number" min={min} step="1" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Button variant="primary" disabled={!amount} onClick={request} className="mb-5">
            {m.requestPayout}
          </Button>
        </div>
        <Notice type="error">{err}</Notice>
      </Card>
      {summary.payouts.length ? (
        <ul className="flex flex-col divide-y divide-line rounded-[20px] bg-card-bg px-4 shadow-e1">
          {summary.payouts.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
              <div>
                <Badge kind="payout" status={p.status}>{m.payoutStatus[p.status]}</Badge>
                <span className="ml-2 text-caption text-ink-soft">{fmtDate(p.createdAt, lang)}</span>
                {p.note && <p className="text-caption text-ink-soft">{p.note}</p>}
              </div>
              <Tokens n={p.amount} className="text-ink" />
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon={Wallet}>{m.noPayouts}</Empty>
      )}
    </div>
  );
}

function Settings({ shop, onSaved }) {
  const { m, lang } = useMarketText();
  const [f, setF] = useState({ name: shop.name, description: shop.description, category: shop.category });
  const [bank, setBank] = useState(shop.payoutInfo || { bankName: "", accountName: "", accountNo: "" });
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState(null);

  async function save(body) {
    setMsg(null);
    const r = await market.updateShop(body);
    if (r.ok) {
      setMsg({ type: "ok", text: m.saved });
      if ("payoutInfo" in body) setPw("");
      onSaved();
    } else setMsg({ type: "error", text: errorText(lang, r) });
  }

  return (
    <div className="grid gap-3 text-left md:grid-cols-2">
      <Card className="flex flex-col gap-3 p-5">
        <Field label={m.shopName}>
          <Input value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label={m.category}>
          <CategorySelect value={f.category} onChange={(category) => setF({ ...f, category })} />
        </Field>
        <Field label={m.shopDesc}>
          <Textarea value={f.description} maxLength={1000} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <Button variant="primary" className="self-end" onClick={() => save(f)}>
          {m.save}
        </Button>
      </Card>
      <Card className="flex flex-col gap-3 p-5">
        <h3 className="font-display text-h3 text-ink">{m.payoutInfo}</h3>
        <Field label={m.bankName}>
          <Input value={bank.bankName} maxLength={60} onChange={(e) => setBank({ ...bank, bankName: e.target.value })} />
        </Field>
        <Field label={m.accountName}>
          <Input value={bank.accountName} maxLength={80} onChange={(e) => setBank({ ...bank, accountName: e.target.value })} />
        </Field>
        <Field label={m.accountNo}>
          <Input inputMode="numeric" value={bank.accountNo} maxLength={20} onChange={(e) => setBank({ ...bank, accountNo: e.target.value })} />
        </Field>
        <Field label={m.payoutPassword}>
          <Input type="password" autoComplete="current-password" value={pw} maxLength={200} onChange={(e) => setPw(e.target.value)} />
        </Field>
        <Button variant="primary" className="self-end" disabled={!pw} onClick={() => save({ payoutInfo: bank, currentPassword: pw })}>
          {m.save}
        </Button>
      </Card>
      <div className="md:col-span-2">
        <Notice type={msg?.type}>{msg?.text}</Notice>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- หน้าหลัก
export default function SellerDashboard() {
  const { me, refreshMe } = useMarket();
  const { m, lang } = useMarketText();
  const { t: rt } = useReviewText();
  const [tab, setTab] = useState("overview");
  const [summary, setSummary] = useState(null);
  const [err, setErr] = useState("");
  const shop = me?.shop;
  const owner = shop && ["approved", "suspended"].includes(shop.status);

  const seq = useRef(0);
  const load = useCallback(async () => {
    const mine = ++seq.current;
    const r = await market.sellerSummary();
    if (mine !== seq.current) return; // มีคำขอใหม่กว่า/ออกจากหน้าแล้ว
    if (r.ok) setSummary(r.data);
    else setErr(errorText(lang, r));
  }, [lang]);
  useEffect(() => {
    if (owner) load();
    const counter = seq; // ตัวนับคำขอ (ref object) — คัดลอกไว้ใช้ตอน cleanup
    return () => {
      counter.current++; // ออกจากหน้า → ผลที่ค้างอยู่ใช้ไม่ได้แล้ว
    };
  }, [owner, load]);

  // ตัวเลข "รอตอบ" บนแท็บรีวิว — อัปเดตทันทีหลังตอบ (ไม่ต้องโหลดสรุปทั้งหน้าใหม่)
  const onReviewCount = useCallback((n) => setSummary((s) => (s && s.counts.unrepliedReviews !== n ? { ...s, counts: { ...s.counts, unrepliedReviews: n } } : s)), []);

  if (!me) return <Loading text={m.loading} />;
  if (!shop || shop.status === "rejected") return <ApplyForm shop={shop} />;
  if (shop.status === "pending")
    return (
      <Card className="mx-auto flex max-w-[520px] flex-col items-center gap-2 p-6">
        <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full bg-gold/20 text-[#b45309] dark:text-gold">
          <Hourglass className="h-7 w-7" strokeWidth={1.8} />
        </span>
        <h2 className="font-display text-h2 text-ink">{shop.name}</h2>
        <p className="text-ink-soft">{m.shopStatus.pending}</p>
      </Card>
    );

  return (
    <div className="flex flex-col gap-4 text-left">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-h2 text-ink">{shop.name}</h2>
        <Badge status={shop.status}>{shop.status === "approved" ? m.shopStatus.approved : m.shopStatus.suspended}</Badge>
      </div>
      {shop.status === "suspended" && shop.statusReason && (
        <Notice type="error">
          {m.reason}: {shop.statusReason}
        </Notice>
      )}
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          ["overview", m.tabs.overview],
          ["products", m.tabs.products],
          ["orders", m.tabs.orders, summary?.counts.toAccept],
          ["reviews", rt.reviews, summary?.counts.unrepliedReviews],
          ["payouts", m.tabs.payouts],
          ["settings", m.tabs.settings],
        ]}
      />
      <Notice type="error">{err}</Notice>
      {!summary ? (
        <Loading text={m.loading} />
      ) : tab === "overview" ? (
        <Overview summary={summary} goTab={setTab} />
      ) : tab === "products" ? (
        <Products />
      ) : tab === "orders" ? (
        <ShopOrders />
      ) : tab === "reviews" ? (
        <SellerReviews onCount={onReviewCount} />
      ) : tab === "payouts" ? (
        <Payouts summary={summary} reload={load} />
      ) : (
        <Settings
          shop={summary.shop}
          onSaved={() => {
            load();
            refreshMe();
          }}
        />
      )}
    </div>
  );
}
