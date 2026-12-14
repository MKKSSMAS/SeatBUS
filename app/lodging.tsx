"use client";
import { validStays } from "../lib/model";
import { useState } from "react";
import { DragBoard, DragTile, DropZone } from "./drag-drop";
import {
  BedDouble,
  Plus,
  MapPin,
  Settings2,
  X,
  Users,
  Download,
  Printer,
} from "lucide-react";
export type Room = {
  id: string;
  name: string;
  capacity: number;
  notes: string;
  guests: string[];
};
export type Stay = {
  id: string;
  name: string;
  type: "Hotel" | "Vila" | "Losmen";
  address: string;
  checkIn: string;
  checkOut: string;
  rooms: Room[];
};
export type Guest = { id: string; name: string; group: string };
const emptyStay = () => ({
  id: "",
  name: "",
  type: "Hotel" as Stay["type"],
  address: "",
  checkIn: "",
  checkOut: "",
  rooms: [] as Room[],
});
const emptyRoom = () => ({
  id: "",
  name: "",
  capacity: 2,
  notes: "",
  guests: [] as string[],
});
export default function Lodging({
  stays,
  guests,
  onChange,
}: {
  stays: Stay[];
  guests: Guest[];
  onChange: (s: Stay[]) => void;
}) {
  const [modal, setModal] = useState<
    "stay" | "room" | "deleteStay" | "deleteRoom" | null
  >(null);
  const [stay, setStay] = useState<Stay>(emptyStay);
  const [room, setRoom] = useState<Room>(emptyRoom);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const guestIds = new Set(guests.map((g) => g.id));
  const assigned = new Set(
    stays.flatMap((s) =>
      s.rooms.flatMap((r) => r.guests.filter((id) => guestIds.has(id))),
    ),
  );
  const capacity = stays.reduce(
    (n, s) => n + s.rooms.reduce((a, r) => a + r.capacity, 0),
    0,
  );
  const rooms = stays.flatMap((s) => s.rooms);
  const currentStay = stays.find((s) => s.id === stay.id);
  function openStay(s?: Stay) {
    setStay(s || emptyStay());
    setError("");
    setModal("stay");
  }
  function openRoom(s: Stay, r?: Room) {
    setStay(s);
    setRoom(
      r
        ? { ...r, guests: r.guests.filter((id) => guestIds.has(id)) }
        : emptyRoom(),
    );
    setQuery("");
    setError("");
    setModal("room");
  }
  function updateRooms(next: Room[]) {
    onChange(stays.map((s) => (s.id === stay.id ? { ...s, rooms: next } : s)));
  }
  function exportRooms() {
    const q = (s: string) =>
      '"' + (/^[=+@-]/.test(s) ? "'" + s : s).replaceAll('"', '""') + '"';
    const rows = [
      [
        "Jenis",
        "Penginapan",
        "Kamar",
        "Kapasitas",
        "Peserta",
        "Kelompok",
        "Check-in",
        "Check-out",
        "Catatan",
      ],
      ...stays.flatMap((s) =>
        s.rooms.flatMap((r) => {
          const people = r.guests
            .map((id) => guests.find((g) => g.id === id))
            .filter(Boolean);
          return (people.length ? people : [undefined]).map((g) => [
            s.type,
            s.name,
            r.name,
            String(r.capacity),
            g?.name || "",
            g?.group || "",
            s.checkIn,
            s.checkOut,
            r.notes,
          ]);
        }),
      ),
    ];
    const url = URL.createObjectURL(
      new Blob(["\ufeff" + rows.map((r) => r.map(q).join(",")).join("\n")], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "pembagian-kamar.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <DragBoard
      onDrop={(id, target) => {
        target = target.startsWith("unassigned:")
          ? "unassigned"
          : target.split(":")[0];
        const dest = stays.flatMap((s) => s.rooms).find((r) => r.id === target);
        if (target !== "unassigned" && !dest) return;
        if (
          dest &&
          !dest.guests.includes(id) &&
          dest.guests.filter((id) => guestIds.has(id)).length >= dest.capacity
        ) {
          setError("Kamar tujuan sudah penuh.");
          return;
        }
        onChange(
          stays.map((s) => ({
            ...s,
            rooms: s.rooms.map((r) => ({
              ...r,
              guests:
                r.id === target
                  ? [
                      ...new Set([
                        ...r.guests.filter((id) => guestIds.has(id)),
                        id,
                      ]),
                    ]
                  : r.guests.filter((g) => g !== id),
            })),
          })),
        );
        setError("");
      }}
    >
      <section className="lodging">
        <div className="section-title">
          <div>
            <h2>Kamar penginapan</h2>
            <p>Atur hotel, vila, losmen, dan pembagian kamar peserta.</p>
          </div>
          <button className="button primary" onClick={() => openStay()}>
            <Plus size={16} />
            Tambah penginapan
          </button>
        </div>
        <div className="lodging-stats">
          <span>
            <BedDouble size={18} />
            <strong>{rooms.length}</strong> kamar
          </span>
          <span>
            <Users size={18} />
            <strong>
              {assigned.size} / {capacity}
            </strong>{" "}
            terisi
          </span>
          <span>
            <strong>{guests.length - assigned.size}</strong> peserta belum
            mendapat kamar
          </span>
          <div className="lodging-exports">
            <button className="button" onClick={exportRooms}>
              <Download size={14} />
              CSV kamar
            </button>
            <button className="button" onClick={() => window.print()}>
              <Printer size={14} />
              Cetak
            </button>
          </div>
        </div>
        {error && !modal && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <DropZone id="unassigned" className="panel tools-card">
          <h3>Peserta belum mendapat kamar</h3>
          <p>
            Geser peserta ke kamar. Geser kembali ke sini untuk melepas kamar.
          </p>
          <div className="unassigned-guests">
            {guests
              .filter((g) => !assigned.has(g.id))
              .map((g) => (
                <DragTile key={g.id} id={g.id} target={"unassigned:" + g.id}>
                  <span className="guest-chip">
                    {g.name}
                    <small>{g.group}</small>
                  </span>
                </DragTile>
              ))}
          </div>
        </DropZone>
        {!stays.length && (
          <div className="panel lodging-empty">
            <BedDouble size={36} />
            <h3>Penginapan pertama untuk perjalanan Anda</h3>
            <p>
              Tambahkan penginapan, buat kamar, lalu pilih peserta yang akan
              menginap.
            </p>
            <button className="button primary" onClick={() => openStay()}>
              <Plus size={16} />
              Tambah penginapan
            </button>
          </div>
        )}
        {stays.map((s) => (
          <article className="panel stay-panel" key={s.id}>
            <div className="stay-header">
              <span className="stay-icon">
                <BedDouble size={23} />
              </span>
              <div>
                <span className="tag neutral">{s.type}</span>
                <h3>{s.name}</h3>
                <p>
                  <MapPin size={12} />
                  {s.address || "Alamat belum diisi"}
                </p>
                {(s.checkIn || s.checkOut) && (
                  <small>
                    {s.checkIn || "—"} → {s.checkOut || "—"}
                  </small>
                )}
              </div>
              <button className="button" onClick={() => openRoom(s)}>
                <Plus size={14} />
                Tambah kamar
              </button>
              <button
                className="icon-button"
                aria-label={`Pengaturan ${s.name}`}
                onClick={() => openStay(s)}
              >
                <Settings2 size={17} />
              </button>
            </div>
            <div className="room-grid">
              {!s.rooms.length && (
                <p className="empty">
                  Belum ada kamar. Tambahkan nomor atau nama kamar.
                </p>
              )}
              {s.rooms.map((r) => {
                const people = r.guests
                  .map((id) => guests.find((g) => g.id === id))
                  .filter(Boolean);
                return (
                  <DropZone id={r.id} className="room-card" key={r.id}>
                    <div className="room-top">
                      <strong>{r.name}</strong>
                      <span className="tag neutral">
                        {people.length} / {r.capacity} orang
                      </span>
                      <button
                        className="icon-button"
                        aria-label={`Atur kamar ${r.name}`}
                        onClick={() => openRoom(s, r)}
                      >
                        <Settings2 size={15} />
                      </button>
                    </div>
                    <div className="capacity-track">
                      <span
                        style={{
                          width: `${(people.length / r.capacity) * 100}%`,
                        }}
                      />
                    </div>
                    {people.length ? (
                      <ul>
                        {people.map((g) => (
                          <li key={g.id}>
                            <DragTile id={g.id} target={r.id + ":" + g.id}>
                              <span className="guest-chip">
                                {g.name}
                                <small>{g.group || "Tanpa kelompok"}</small>
                              </span>
                            </DragTile>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="room-empty">Kamar masih kosong</p>
                    )}
                    {r.notes && <p className="room-note">{r.notes}</p>}
                    <button
                      className="room-manage"
                      onClick={() => openRoom(s, r)}
                    >
                      Atur penghuni →
                    </button>
                  </DropZone>
                );
              })}
            </div>
          </article>
        ))}
        {modal && (
          <div className="modal-backdrop" onClick={() => setModal(null)}>
            <section
              className="modal"
              role="dialog"
              aria-modal="true"
              aria-label="Pengaturan penginapan"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-heading">
                <div>
                  <span className="overline">SEATBUS · PENGINAPAN</span>
                  <h2>
                    {modal === "stay"
                      ? stay.id
                        ? "Edit penginapan"
                        : "Tambah penginapan"
                      : modal === "room"
                        ? room.id
                          ? "Atur kamar"
                          : "Tambah kamar"
                        : "Konfirmasi penghapusan"}
                  </h2>
                </div>
                <button
                  className="icon-button"
                  aria-label="Tutup"
                  onClick={() => setModal(null)}
                >
                  <X size={20} />
                </button>
              </div>
              {modal === "stay" ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (
                      stay.checkIn &&
                      stay.checkOut &&
                      stay.checkOut < stay.checkIn
                    )
                      return setError(
                        "Tanggal keluar tidak boleh sebelum tanggal masuk.",
                      );
                    onChange(
                      stay.id
                        ? stays.map((s) => (s.id === stay.id ? stay : s))
                        : [...stays, { ...stay, id: crypto.randomUUID() }],
                    );
                    setModal(null);
                  }}
                >
                  <label>
                    Nama penginapan *
                    <input
                      required
                      autoFocus
                      value={stay.name}
                      onChange={(e) =>
                        setStay({ ...stay, name: e.target.value })
                      }
                      placeholder="Contoh: Hotel Bintang"
                    />
                  </label>
                  <label>
                    Jenis penginapan
                    <select
                      value={stay.type}
                      onChange={(e) =>
                        setStay({
                          ...stay,
                          type: e.target.value as Stay["type"],
                        })
                      }
                    >
                      <option>Hotel</option>
                      <option>Vila</option>
                      <option>Losmen</option>
                    </select>
                  </label>
                  <label>
                    Alamat
                    <input
                      value={stay.address}
                      onChange={(e) =>
                        setStay({ ...stay, address: e.target.value })
                      }
                    />
                  </label>
                  <div className="form-row">
                    <label>
                      Tanggal masuk
                      <input
                        type="date"
                        value={stay.checkIn}
                        onChange={(e) =>
                          setStay({ ...stay, checkIn: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Tanggal keluar
                      <input
                        type="date"
                        min={stay.checkIn || undefined}
                        value={stay.checkOut}
                        onChange={(e) =>
                          setStay({ ...stay, checkOut: e.target.value })
                        }
                      />
                    </label>
                  </div>
                  {error && (
                    <p role="alert" className="form-error">
                      {error}
                    </p>
                  )}
                  <div className="modal-footer">
                    {stay.id && (
                      <button
                        type="button"
                        className="button danger"
                        onClick={() => setModal("deleteStay")}
                      >
                        Hapus penginapan
                      </button>
                    )}
                    <button className="button primary">
                      Simpan penginapan
                    </button>
                  </div>
                </form>
              ) : modal === "room" ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (room.guests.length > room.capacity)
                      return setError(
                        "Kapasitas tidak cukup untuk penghuni yang dipilih.",
                      );
                    if (
                      currentStay?.rooms.some(
                        (r) =>
                          r.id !== room.id &&
                          r.name.trim().toLowerCase() ===
                            room.name.trim().toLowerCase(),
                      )
                    )
                      return setError(
                        "Nama kamar sudah digunakan di penginapan ini.",
                      );
                    updateRooms(
                      room.id
                        ? currentStay!.rooms.map((r) =>
                            r.id === room.id ? room : r,
                          )
                        : [
                            ...currentStay!.rooms,
                            { ...room, id: crypto.randomUUID() },
                          ],
                    );
                    setModal(null);
                  }}
                >
                  <div className="form-row">
                    <label>
                      Nomor / nama kamar *
                      <input
                        required
                        autoFocus
                        value={room.name}
                        onChange={(e) =>
                          setRoom({ ...room, name: e.target.value })
                        }
                        placeholder="Contoh: 101 / Melati"
                      />
                    </label>
                    <label>
                      Kapasitas orang
                      <input
                        type="number"
                        required
                        min="1"
                        max="100"
                        value={room.capacity}
                        onChange={(e) =>
                          setRoom({ ...room, capacity: +e.target.value })
                        }
                      />
                    </label>
                  </div>
                  <label>
                    Catatan kamar
                    <textarea
                      value={room.notes}
                      onChange={(e) =>
                        setRoom({ ...room, notes: e.target.value })
                      }
                      placeholder="Lantai, tipe tempat tidur, atau fasilitas"
                    />
                  </label>
                  <div className="guest-heading">
                    <strong>Penghuni kamar</strong>
                    <span>
                      {room.guests.length} / {room.capacity} dipilih
                    </span>
                  </div>
                  <input
                    className="guest-search"
                    placeholder="Cari peserta penginapan..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <div className="guest-picker">
                    {guests
                      .filter((g) =>
                        `${g.name} ${g.group}`
                          .toLowerCase()
                          .includes(query.toLowerCase()),
                      )
                      .map((g) => {
                        const selected = room.guests.includes(g.id);
                        const other = stays
                          .flatMap((s) => s.rooms.map((r) => ({ s, r })))
                          .find(
                            ({ r }) =>
                              r.id !== room.id && r.guests.includes(g.id),
                          );
                        return (
                          <label
                            key={g.id}
                            className={
                              "guest-option " + (other ? "unavailable" : "")
                            }
                          >
                            <input
                              type="checkbox"
                              checked={selected}
                              disabled={
                                !!other ||
                                (!selected &&
                                  room.guests.length >= room.capacity)
                              }
                              onChange={() => {
                                setRoom({
                                  ...room,
                                  guests: selected
                                    ? room.guests.filter((id) => id !== g.id)
                                    : [...room.guests, g.id],
                                });
                                setError("");
                              }}
                            />
                            <span>
                              <strong>{g.name}</strong>
                              <small>
                                {other
                                  ? `${other.s.name} · ${other.r.name}`
                                  : g.group || "Belum mendapat kamar"}
                              </small>
                            </span>
                          </label>
                        );
                      })}
                    {!guests.length && (
                      <p className="empty">
                        Tambahkan peserta bus atau daftar tunggu dahulu.
                      </p>
                    )}
                  </div>
                  <p className="guest-help">
                    Peserta hanya dapat menempati satu kamar. Lepaskan dari
                    kamar sebelumnya untuk memindahkan.
                  </p>
                  {error && (
                    <p role="alert" className="form-error">
                      {error}
                    </p>
                  )}
                  <div className="modal-footer">
                    {room.id && (
                      <button
                        type="button"
                        className="button danger"
                        onClick={() => setModal("deleteRoom")}
                      >
                        Hapus kamar
                      </button>
                    )}
                    <button className="button primary">Simpan kamar</button>
                  </div>
                </form>
              ) : (
                <>
                  <p>
                    {modal === "deleteStay"
                      ? `Hapus ${stay.name} beserta seluruh kamarnya?`
                      : `Hapus kamar ${room.name}?`}{" "}
                    Peserta tetap terdaftar dan dapat ditempatkan ke kamar lain.
                  </p>
                  <div className="modal-footer">
                    <button
                      className="button"
                      onClick={() =>
                        setModal(modal === "deleteStay" ? "stay" : "room")
                      }
                    >
                      Batal
                    </button>
                    <button
                      className="button danger"
                      onClick={() => {
                        if (modal === "deleteStay")
                          onChange(stays.filter((s) => s.id !== stay.id));
                        else
                          updateRooms(
                            currentStay!.rooms.filter((r) => r.id !== room.id),
                          );
                        setModal(null);
                      }}
                    >
                      Hapus
                    </button>
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </section>
    </DragBoard>
  );
}
