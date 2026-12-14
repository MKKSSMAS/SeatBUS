import { NextResponse } from "next/server";
import { randomBytes, randomUUID } from "node:crypto";
import {
  admin,
  configured,
  db,
  equal,
  hash,
  HttpError,
  limit,
  login,
  logout,
  readState,
  transaction,
} from "../../../lib/server";
import { Data, valid, migrate } from "../../../lib/model";
import { duplicate, moveRoom, moveSeat, people } from "../../../lib/moves";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const json = (v: unknown, status = 200) =>
  NextResponse.json(v, { status, headers: { "Cache-Control": "no-store" } });
function availability(d: Data) {
  const ids = new Set(people(d).map((p) => p.id));
  return {
    groups: d.groups || [],
    buses: d.buses.map((b) => ({
      id: b.id,
      name: b.name,
      capacity: b.capacity,
      blocked: b.blocked,
      occupied: Object.keys(b.seats).map(Number),
    })),
    stays: (d.stays || []).map((s) => ({
      id: s.id,
      name: s.name,
      type: s.type,
      rooms: s.rooms.map((r) => ({
        id: r.id,
        name: r.name,
        capacity: r.capacity,
        occupied: r.guests.filter((id) => ids.has(id)).length,
      })),
    })),
  };
}
function error(e: unknown) {
  if (e instanceof HttpError) return json({ error: e.message }, e.status);
  console.error("SeatBUS API:", e instanceof Error ? e.message : "unknown");
  return json(
    { error: "Layanan online belum tersedia. Coba lagi atau hubungi panitia." },
    503,
  );
}
async function portal(token: unknown) {
  if (typeof token !== "string" || token.length < 40)
    throw new HttpError(401, "Link peserta tidak valid.");
  const sql = await db();
  const [r] =
    await sql`SELECT pax_id FROM seatbus_portal WHERE token_hash=${hash(token)}`;
  if (!r) throw new HttpError(401, "Link peserta tidak valid.");
  return r.pax_id as string;
}
function inputPax(v: Record<string, unknown>, groups: string[]) {
  const name = String(v.name || "").trim(),
    phone = String(v.phone || "").trim(),
    group = String(v.group || "").trim();
  if (
    name.length < 2 ||
    name.length > 100 ||
    !/^\+?[\d\s()-]{8,20}$/.test(phone) ||
    !groups.includes(group)
  )
    throw new HttpError(400, "Nama, nomor WhatsApp, dan kelompok wajib valid.");
  return {
    id: randomUUID(),
    name,
    phone,
    group,
    notes: String(v.notes || "").slice(0, 500),
    status: "dp",
    checked: false,
  };
}
export async function GET(request: Request) {
  try {
    if (!configured()) return json({ configured: false, admin: false });
    const url = new URL(request.url);
    if (url.searchParams.has("public")) {
      const { data } = await readState();
      return json(availability(data));
    }
    if (!(await admin())) return json({ admin: false, configured: true }, 401);
    const state = await readState();
    return json({ ...state, admin: true, configured: true });
  } catch (e) {
    return error(e);
  }
}
export async function POST(request: Request) {
  try {
    if (request.headers.get("origin") !== new URL(request.url).origin)
      throw new HttpError(403, "Asal permintaan tidak valid.");
    if (!configured())
      throw new HttpError(
        503,
        "Database dan akses panitia belum dikonfigurasi.",
      );
    if (Number(request.headers.get("content-length") || 0) > 2_000_000)
      throw new HttpError(413, "Data terlalu besar.");
    const raw = await request.text();
    if (raw.length > 2_000_000) throw new HttpError(413, "Data terlalu besar.");
    const body = JSON.parse(raw);
    const ip = hash(
      request.headers.get("x-forwarded-for")?.split(",")[0] || "local",
    );
    if (body.action === "login") {
      await limit("login:" + ip, 10);
      await login(String(body.password || ""));
      return json({ ok: true });
    }
    if (body.action === "logout") {
      await logout();
      return json({ ok: true });
    }
    if (body.action === "register") {
      await limit("register:" + ip, 20);
      const token = randomBytes(32).toString("hex");
      const out = await transaction(async (d, tx) => {
        if (people(d).length >= 5000)
          throw new HttpError(400, "Pendaftaran sudah penuh.");
        const pax = inputPax(body, d.groups || []);
        if (people(d).some((p) => duplicate(p, pax)))
          throw new HttpError(
            409,
            "Peserta sudah terdaftar. Hubungi panitia untuk link peserta.",
          );
        let next: Data = { ...d, waiting: [...d.waiting, pax] };
        try {
          if (body.seat) next = moveSeat(next, pax.id, body.seat);
          if (body.room) next = moveRoom(next, pax.id, body.room);
        } catch (e) {
          throw new HttpError(409, (e as Error).message);
        }
        await tx`INSERT INTO seatbus_portal(pax_id,token_hash) VALUES(${pax.id},${hash(token)})`;
        return { data: next, result: { token, paxId: pax.id } };
      });
      return json(out.result);
    }
    if (body.action === "portal" || body.action === "request") {
      await limit("portal:" + ip, 100);
      const id = await portal(body.token);
      if (body.action === "portal") {
        const { data } = await readState();
        const pax = people(data).find((p) => p.id === id);
        if (!pax) throw new HttpError(404, "Peserta sudah tidak terdaftar.");
        const bus = data.buses.find((b) =>
          Object.values(b.seats).some((p) => p.id === id),
        );
        const seat =
          bus && Object.entries(bus.seats).find(([, p]) => p.id === id)?.[0];
        const stay = data.stays?.find((s) =>
          s.rooms.some((r) => r.guests.includes(id)),
        );
        const room = stay?.rooms.find((r) => r.guests.includes(id));
        return json({
          pax,
          seat: bus ? `${bus.name} · Kursi ${seat}` : "Daftar tunggu",
          room: stay ? `${stay.name} · ${room!.name}` : "Belum mendapat kamar",
          requests: (data.requests || []).filter((r) => r.paxId === id),
          ...availability(data),
        });
      }
      const out = await transaction(async (d) => {
        if (
          !["seat", "room"].includes(body.kind) ||
          typeof body.target !== "string" ||
          body.target.length > 160
        )
          throw new HttpError(400, "Tujuan tidak valid.");
        if (
          (d.requests || []).some(
            (r) =>
              r.paxId === id && r.kind === body.kind && r.status === "pending",
          )
        )
          throw new HttpError(
            409,
            "Masih ada permintaan serupa yang menunggu persetujuan.",
          );
        try {
          if (body.kind === "seat") moveSeat(d, id, body.target);
          else moveRoom(d, id, body.target);
        } catch (e) {
          throw new HttpError(409, (e as Error).message);
        }
        return {
          data: {
            ...d,
            requests: [
              ...(d.requests || []),
              {
                id: randomUUID(),
                paxId: id,
                kind: body.kind,
                target: body.target,
                reason: String(body.reason || "").slice(0, 500),
                status: "pending",
                createdAt: new Date().toISOString(),
              },
            ],
          },
          result: { ok: true },
        };
      });
      return json(out.result);
    }
    if (!(await admin())) throw new HttpError(401, "Silakan login panitia.");
    if (body.action === "save") {
      if (
        !valid(body.data) ||
        !Array.isArray(body.data.groups) ||
        body.data.groups.length > 100 ||
        !body.data.groups.every(
          (s: unknown) =>
            typeof s === "string" && s.trim().length > 0 && s.length <= 100,
        ) ||
        people(body.data).length > 5000
      )
        throw new HttpError(400, "Data tidak valid.");
      const sql = await db();
      const incoming = migrate(body.data);
      const [row] =
        await sql`UPDATE seatbus_state SET data=${sql.json(incoming as never)},revision=revision+1 WHERE id=1 AND revision=${body.revision} RETURNING revision`;
      if (!row)
        throw new HttpError(
          409,
          "Data berubah di perangkat lain. Muat data terbaru sebelum menyimpan kembali.",
        );
      return json({ revision: row.revision });
    }
    if (body.action === "review") {
      const out = await transaction(async (d) => {
        const r = d.requests?.find(
          (r) => r.id === body.id && r.status === "pending",
        );
        if (!r) throw new HttpError(409, "Permintaan sudah diproses.");
        let next = d;
        if (body.approve) {
          try {
            next =
              r.kind === "seat"
                ? moveSeat(d, r.paxId, r.target)
                : moveRoom(d, r.paxId, r.target);
          } catch (e) {
            throw new HttpError(409, (e as Error).message);
          }
        }
        return {
          data: {
            ...next,
            requests: next.requests!.map((x) =>
              x.id === r.id
                ? {
                    ...x,
                    status: body.approve
                      ? ("approved" as const)
                      : ("rejected" as const),
                  }
                : x,
            ),
          },
          result: { ok: true },
        };
      });
      return json(out.result);
    }
    if (body.action === "issueLink") {
      const sql = await db();
      const { data } = await readState();
      if (!people(data).some((p) => p.id === body.id))
        throw new HttpError(404, "Peserta tidak ditemukan.");
      const token = randomBytes(32).toString("hex");
      await sql`INSERT INTO seatbus_portal(pax_id,token_hash) VALUES(${body.id},${hash(token)}) ON CONFLICT(pax_id) DO UPDATE SET token_hash=EXCLUDED.token_hash`;
      return json({ token });
    }
    throw new HttpError(400, "Aksi tidak dikenal.");
  } catch (e) {
    if (e instanceof SyntaxError)
      return json({ error: "Format data tidak valid." }, 400);
    return error(e);
  }
}
