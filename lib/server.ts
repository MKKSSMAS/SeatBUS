import postgres from "postgres";
import {
  createHmac,
  timingSafeEqual,
  createHash,
  randomBytes,
} from "node:crypto";
import { cookies } from "next/headers";
import { Data, emptyData } from "./model";
let client: ReturnType<typeof postgres>;
let initialized: Promise<unknown> | undefined;
export function configured() {
  return (
    !!(process.env.SEATBUS_POSTGRES_URL || process.env.POSTGRES_URL || process.env.DATABASE_URL) &&
    !!process.env.SEATBUS_ADMIN_PASSWORD
  );
}
export async function db() {
  const url = process.env.SEATBUS_POSTGRES_URL || process.env.POSTGRES_URL || process.env.DATABASE_URL;
  if (!url) throw Error("Database belum dikonfigurasi.");
  client ??= postgres(url, {
    ssl: "require",
    prepare: false,
    max: 3,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  initialized ??= (async () => {
    await client`CREATE TABLE IF NOT EXISTS seatbus_state (id integer PRIMARY KEY CHECK(id=1), revision integer NOT NULL DEFAULT 0, data jsonb NOT NULL)`;
    await client`CREATE TABLE IF NOT EXISTS seatbus_portal (pax_id text PRIMARY KEY, token_hash text UNIQUE NOT NULL)`;
    await client`CREATE TABLE IF NOT EXISTS seatbus_limits (key text PRIMARY KEY, hits integer NOT NULL, expires_at timestamptz NOT NULL)`;
    await client`ALTER TABLE seatbus_state ENABLE ROW LEVEL SECURITY`;
    await client`ALTER TABLE seatbus_portal ENABLE ROW LEVEL SECURITY`;
    await client`ALTER TABLE seatbus_limits ENABLE ROW LEVEL SECURITY`;
    await client`INSERT INTO seatbus_state(id,data) VALUES (1,${client.json(emptyData() as never)}) ON CONFLICT DO NOTHING`;
  })().catch((e) => {
    initialized = undefined;
    throw e;
  });
  await initialized;
  return client;
}
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function readState() {
  const sql = await db();
  const [r] = await sql`SELECT revision,data FROM seatbus_state WHERE id=1`;
  return { revision: r.revision as number, data: r.data as Data };
}
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
function secret() {
  const p = process.env.SEATBUS_ADMIN_PASSWORD;
  if (!p || p.length < 14)
    throw new HttpError(
      503,
      "Panitia belum mengatur password minimal 14 karakter.",
    );
  return p;
}
function signature(s: string) {
  return createHmac("sha256", secret()).update(s).digest("hex");
}
export function equal(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export async function admin() {
  const v = (await cookies()).get("seatbus-session")?.value;
  if (!v) return false;
  const [expires, nonce, sig] = v.split(".");
  return (
    +expires > Date.now() &&
    !!sig &&
    equal(signature(expires + "." + nonce), sig)
  );
}
export async function login(password: string) {
  if (!equal(hash(password), hash(secret())))
    throw new HttpError(401, "Password tidak sesuai.");
  const payload = `${Date.now() + 8 * 3600_000}.${randomBytes(16).toString("hex")}`;
  (await cookies()).set("seatbus-session", payload + "." + signature(payload), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 8 * 3600,
  });
}
export async function logout() {
  (await cookies()).delete("seatbus-session");
}
export async function limit(key: string, max: number) {
  const sql = await db();
  const [r] =
    await sql`INSERT INTO seatbus_limits(key,hits,expires_at) VALUES(${key},1,now()+interval '15 minutes') ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN seatbus_limits.expires_at<now() THEN 1 ELSE seatbus_limits.hits+1 END,expires_at=CASE WHEN seatbus_limits.expires_at<now() THEN now()+interval '15 minutes' ELSE seatbus_limits.expires_at END RETURNING hits`;
  if (r.hits > max)
    throw new HttpError(
      429,
      "Terlalu banyak percobaan. Coba lagi dalam 15 menit.",
    );
}
export async function transaction<T>(
  fn: (
    data: Data,
    sql: postgres.TransactionSql,
  ) => Promise<{ data: Data; result: T }>,
) {
  const sql = await db();
  return sql.begin(async (tx) => {
    const [r] =
      await tx`SELECT data,revision FROM seatbus_state WHERE id=1 FOR UPDATE`;
    const { data, result } = await fn(r.data as Data, tx);
    await tx`UPDATE seatbus_state SET data=${tx.json(data as never)},revision=revision+1 WHERE id=1`;
    return { result, revision: r.revision + 1 };
  });
}
