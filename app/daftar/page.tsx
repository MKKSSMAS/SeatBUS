"use client";
import { useEffect, useState } from "react";
import { api } from "../cloud";
type Availability = {
  groups: string[];
  buses: {
    id: string;
    name: string;
    capacity: number;
    blocked: number[];
    occupied: number[];
  }[];
  stays: {
    id: string;
    name: string;
    type: string;
    rooms: { id: string; name: string; capacity: number; occupied: number }[];
  }[];
};
export default function Registration() {
  const [available, setAvailable] = useState<Availability | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const [portal, setPortal] = useState<any>(null);
  const [seat, setSeat] = useState(""),
    [room, setRoom] = useState("");
  const [kind, setKind] = useState("seat"),
    [target, setTarget] = useState(""),
    [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [name, setName] = useState(""),
    [phone, setPhone] = useState(""),
    [group, setGroup] = useState(""),
    [notes, setNotes] = useState("");
  async function load(t = token) {
    setError("");
    try {
      if (t) {
        const p = await api({ action: "portal", token: t });
        setPortal(p);
        setAvailable(p);
      } else {
        const r = await fetch("/api/manage?public=1", { cache: "no-store" });
        const v = await r.json();
        if (!r.ok || v.configured === false)
          throw Error(
            v.error || "Pendaftaran online belum aktif. Hubungi panitia.",
          );
        setAvailable(v);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    const t = window.location.hash.slice(1);
    setToken(t);
    load(t);
    const timer = setInterval(() => load(t), 15000);
    return () => clearInterval(timer);
  }, []);
  const choices =
    available?.buses.flatMap((b) =>
      Array.from({ length: b.capacity }, (_, i) => i + 1)
        .filter((n) => !b.blocked.includes(n) && !b.occupied.includes(n))
        .map((n) => ({ id: `${b.id}|${n}`, name: `${b.name} · Kursi ${n}` })),
    ) || [];
  const rooms =
    available?.stays.flatMap((s) =>
      s.rooms
        .filter((r) => r.occupied < r.capacity)
        .map((r) => ({
          id: r.id,
          name: `${s.type} ${s.name} · ${r.name} (${r.capacity - r.occupied} tersedia)`,
        })),
    ) || [];
  return (
    <div className="public-page">
      <header>
        <a className="brand" href="/daftar">
          SeatBUS
        </a>
        <a className="button" href="/login">
          Login panitia
        </a>
      </header>
      <main className="public-main">
        <div className="eyebrow">PERJALANAN BERSAMA MKKS</div>
        <h1>{portal ? "Portal peserta" : "Daftar perjalanan Anda"}</h1>
        <p className="public-intro">
          {portal
            ? "Lihat penempatan dan ajukan perubahan kepada panitia."
            : "Isi data, pilih kursi dan kamar yang tersedia. Panitia akan membantu pengaturan perjalanan."}
        </p>
        {error && (
          <div className="import-errors" role="alert">
            {error}
            <button className="button" onClick={() => load()}>
              Coba lagi
            </button>
          </div>
        )}
        {message && (
          <p className="tools-message" role="status">
            {message}
          </p>
        )}
        {portal ? (
          <>
            <section className="panel tools-card">
              <span className="tag neutral">PESERTA TERDAFTAR</span>
              <h2>{portal.pax.name}</h2>
              <p>
                {portal.pax.group} · {portal.pax.phone}
              </p>
              <div className="portal-placement">
                <div>
                  <small>Kursi bus</small>
                  <strong>{portal.seat}</strong>
                </div>
                <div>
                  <small>Kamar penginapan</small>
                  <strong>{portal.room}</strong>
                </div>
              </div>
              <label>
                Link pribadi Anda
                <div className="link-box">
                  <input
                    readOnly
                    value={
                      typeof window !== "undefined"
                        ? window.location.origin + "/daftar#" + token
                        : ""
                    }
                  />
                  <button
                    className="button"
                    onClick={() =>
                      navigator.clipboard
                        .writeText(window.location.href)
                        .then(() =>
                          setMessage(
                            "Link pribadi disalin. Simpan link ini untuk akses berikutnya.",
                          ),
                        )
                    }
                  >
                    Salin
                  </button>
                </div>
              </label>
              <p>
                Simpan link pribadi ini. Link memberi akses ke data Anda dan
                pengajuan pindah; bagikan hanya kepada orang yang Anda percaya.
              </p>
            </section>
            <section className="panel tools-card">
              <h2>Ajukan pindah kursi / kamar</h2>
              <p>
                Penempatan tetap berlaku sampai panitia menyetujui. Tujuan yang
                penuh tidak dapat dipilih.
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  setError("");
                  try {
                    await api({
                      action: "request",
                      token,
                      kind,
                      target,
                      reason,
                    });
                    setTarget("");
                    setReason("");
                    setMessage(
                      "Permintaan dikirim. Menunggu persetujuan panitia.",
                    );
                    await load();
                  } catch (e) {
                    setError((e as Error).message);
                    await load();
                  }
                  setBusy(false);
                }}
              >
                <label>
                  Jenis perubahan
                  <select
                    value={kind}
                    onChange={(e) => {
                      setKind(e.target.value);
                      setTarget("");
                    }}
                  >
                    <option value="seat">Pindah kursi bus</option>
                    <option value="room">Pindah kamar</option>
                  </select>
                </label>
                <label>
                  Tujuan *
                  <select
                    required
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                  >
                    <option value="">Pilih tujuan tersedia</option>
                    {(kind === "seat" ? choices : rooms).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Alasan permintaan
                  <textarea
                    required
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <button className="button primary" disabled={busy || !target}>
                  Kirim permintaan ke panitia
                </button>
              </form>
            </section>
            <section className="panel tools-card">
              <h2>Riwayat permintaan</h2>
              {portal.requests.length ? (
                portal.requests
                  .slice()
                  .reverse()
                  .map((r: any) => (
                    <div className="request-row" key={r.id}>
                      <div>
                        <strong>
                          {r.kind === "seat" ? "Pindah kursi" : "Pindah kamar"}
                        </strong>
                        <p>{r.reason}</p>
                        <small>
                          {new Date(r.createdAt).toLocaleString("id-ID")}
                        </small>
                      </div>
                      <span
                        className={
                          "tag " +
                          (r.status === "approved"
                            ? "paid"
                            : r.status === "rejected"
                              ? "vip"
                              : "dp")
                        }
                      >
                        {r.status === "approved"
                          ? "Disetujui"
                          : r.status === "rejected"
                            ? "Ditolak"
                            : "Menunggu panitia"}
                      </span>
                    </div>
                  ))
              ) : (
                <p>Belum ada permintaan pindah.</p>
              )}
            </section>
          </>
        ) : available ? (
          <section className="panel tools-card">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setError("");
                try {
                  const v = await api({
                    action: "register",
                    name,
                    phone,
                    group,
                    notes,
                    seat,
                    room,
                  });
                  setToken(v.token);
                  window.history.replaceState(null, "", "#" + v.token);
                  await load(v.token);
                  setMessage(
                    "Pendaftaran berhasil. Simpan link pribadi Anda di bawah.",
                  );
                } catch (e) {
                  setError((e as Error).message);
                  await load("");
                }
                setBusy(false);
              }}
            >
              <h2>Data peserta</h2>
              <label>
                Nama lengkap *
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                />
              </label>
              <label>
                WhatsApp *
                <input
                  required
                  type="tel"
                  minLength={8}
                  maxLength={20}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  autoComplete="tel"
                />
              </label>
              <label>
                Asal / kelompok *
                <select
                  required
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                >
                  <option value="">Pilih kelompok</option>
                  {available.groups.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </label>
              <label>
                Kursi bus
                <select value={seat} onChange={(e) => setSeat(e.target.value)}>
                  <option value="">Belum memilih / daftar tunggu</option>
                  {choices.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Kamar penginapan
                <select value={room} onChange={(e) => setRoom(e.target.value)}>
                  <option value="">Belum memilih kamar</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Catatan
                <textarea
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Kebutuhan khusus atau catatan"
                />
              </label>
              <p>
                Data Anda disimpan online untuk pengaturan perjalanan oleh
                panitia. Pendaftaran berstatus belum lunas sampai dikonfirmasi
                panitia.
              </p>
              <button className="button primary" disabled={busy}>
                {busy ? "Mendaftarkan..." : "Daftar & simpan pilihan"}
              </button>
            </form>
          </section>
        ) : (
          !error && <p>Memuat pendaftaran...</p>
        )}
        <footer>SeatBUS · Perjalanan bersama, lebih teratur.</footer>
      </main>
    </div>
  );
}
