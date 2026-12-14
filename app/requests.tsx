"use client";
import { useState } from "react";
import { Data } from "../lib/model";
import { people } from "../lib/moves";
import { api } from "./cloud";
export default function Requests({
  data,
  reload,
}: {
  data: Data;
  reload: () => Promise<void>;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState("");
  const requests = (data.requests || []).slice().reverse();
  return (
    <section className="panel tools-card">
      <h2>Persetujuan pindah</h2>
      <p>
        Ketersediaan tujuan diperiksa lagi ketika menyetujui. Peserta tidak
        berpindah sebelum disetujui.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!requests.length && <p className="empty">Belum ada permintaan.</p>}
      {requests.map((r) => {
        const p = people(data).find((p) => p.id === r.paxId);
        const [bus, n] = r.target.split("|");
        const dest =
          r.kind === "seat"
            ? `${data.buses.find((b) => b.id === bus)?.name || "Bus dihapus"} · Kursi ${n}`
            : (data.stays || [])
                .flatMap((s) => s.rooms.map((room) => ({ s, room })))
                .filter((x) => x.room.id === r.target)
                .map((x) => `${x.s.name} · ${x.room.name}`)[0] ||
              "Kamar dihapus";
        return (
          <div className="request-row" key={r.id}>
            <div>
              <strong>{p?.name || "Peserta dihapus"}</strong>
              <p>
                {r.kind === "seat" ? "Pindah kursi" : "Pindah kamar"} → {dest}
              </p>
              <p>{r.reason}</p>
              <small>{new Date(r.createdAt).toLocaleString("id-ID")}</small>
            </div>
            {r.status === "pending" ? (
              <div className="tools-actions">
                {[false, true].map((approve) => (
                  <button
                    className={"button " + (approve ? "primary" : "")}
                    key={String(approve)}
                    disabled={!!busy}
                    onClick={async () => {
                      setBusy(r.id);
                      setError("");
                      try {
                        await api({ action: "review", id: r.id, approve });
                        await reload();
                      } catch (e) {
                        setError((e as Error).message);
                      }
                      setBusy("");
                    }}
                  >
                    {approve ? "Setujui" : "Tolak"}
                  </button>
                ))}
              </div>
            ) : (
              <span
                className={"tag " + (r.status === "approved" ? "paid" : "vip")}
              >
                {r.status === "approved" ? "Disetujui" : "Ditolak"}
              </span>
            )}
          </div>
        );
      })}
    </section>
  );
}
