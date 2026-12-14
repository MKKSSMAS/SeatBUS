"use client";
import { useEffect, useRef, useState } from "react";
import { useCloud, LoginGate, api } from "./cloud";
import ParticipantTools from "./participant-tools";
import Requests from "./requests";
import { DragBoard, DragTile, DropZone } from "./drag-drop";
import { moveSeat } from "../lib/moves";
import { Data, Pax, Bus, valid, migrate, emptyData } from "../lib/model";
import Lodging, { Stay } from "./lodging";
import {
  BedDouble,
  BusFront,
  LayoutDashboard,
  Users,
  Armchair,
  CheckCheck,
  Plus,
  Search,
  Download,
  Upload,
  ChevronRight,
  ArrowUpRight,
  MapPin,
  MoreHorizontal,
  X,
  Printer,
  Settings2,
  ArrowRightLeft,
  ShieldCheck,
  Clock,
  Trash2,
  Menu,
  FileSpreadsheet,
} from "lucide-react";
const blank = (): Pax => ({
  name: "",
  group: "",
  phone: "",
  status: "paid",
  notes: "",
  checked: false,
});
function saveFile(name: string, text: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob(["\ufeff" + text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function Home() {
  const { data, setData, ready, auth, sync, conflict, load, busy } = useCloud();
  const [active, setActive] = useState("bus-1");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [mode, setMode] = useState(false);
  const [view, setView] = useState("denah");
  const [modal, setModal] = useState<string | null>(null);
  const [seat, setSeat] = useState<number | null>(null);
  const [pax, setPax] = useState<Pax>(blank);
  const [busForm, setBusForm] = useState({
    name: "",
    plate: "",
    leader: "",
    capacity: 50,
    layout: "2-2",
  });
  const [notice, setNotice] = useState("");
  const [editLayout, setEditLayout] = useState(false);
  const [target, setTarget] = useState("");
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(""), 3500);
      return () => clearTimeout(t);
    }
  }, [notice]);
  const bus = data.buses.find((b) => b.id === active) || data.buses[0];
  const all = data.buses.flatMap((b) => Object.values(b.seats));
  const total = data.buses.reduce(
    (a, b) => a + b.capacity - b.blocked.length,
    0,
  );
  const occupied = Object.keys(bus.seats).length;
  const checked = Object.values(bus.seats).filter((p) => p.checked).length;
  function updateBus(fn: (b: Bus) => Bus) {
    setData((d) => ({
      ...d,
      buses: d.buses.map((b) => (b.id === bus.id ? fn(b) : b)),
    }));
  }
  function openSeat(n: number) {
    if (editLayout) {
      if (bus.seats[n])
        return setNotice("Kosongkan kursi sebelum mengubahnya menjadi lorong.");
      updateBus((b) => ({
        ...b,
        blocked: b.blocked.includes(n)
          ? b.blocked.filter((x) => x !== n)
          : [...b.blocked, n],
      }));
      return;
    }
    if (mode && bus.seats[n]) {
      updateBus((b) => ({
        ...b,
        seats: {
          ...b.seats,
          [n]: { ...b.seats[n], checked: !b.seats[n].checked },
        },
      }));
      return;
    }
    setSeat(n);
    setPax(bus.seats[n] || blank());
    setModal("seat");
  }
  function storePax() {
    if (!pax.name.trim()) return;
    const id = pax.id || crypto.randomUUID();
    if (modal === "waiting")
      setData((d) => ({
        ...d,
        waiting: [...d.waiting, { ...pax, id, name: pax.name.trim() }],
      }));
    else if (seat)
      updateBus((b) => ({
        ...b,
        seats: { ...b.seats, [seat]: { ...pax, id, name: pax.name.trim() } },
      }));
    setModal(null);
    setNotice("Data peserta berhasil disimpan");
  }
  function removeSeat(wait = false) {
    if (!seat) return;
    const person = bus.seats[seat];
    setData((d) => ({
      ...d,
      waiting: wait && person ? [...d.waiting, person] : d.waiting,
      buses: d.buses.map((b) => {
        if (b.id !== bus.id) return b;
        const seats = { ...b.seats };
        delete seats[seat];
        return { ...b, seats };
      }),
    }));
    setModal(null);
  }
  function autoAssign() {
    let pending = [...data.waiting];
    const buses = data.buses.map((b) => {
      const seats = { ...b.seats };
      for (let n = 1; n <= b.capacity && pending.length; n++)
        if (!seats[n] && !b.blocked.includes(n)) seats[n] = pending.shift()!;
      return { ...b, seats };
    });
    setData((d) => ({ ...d, buses, waiting: pending }));
    setNotice("Peserta dialokasikan ke kursi kosong");
  }
  function exportCSV() {
    const q = (x: string) =>
      '"' + (/^[=+@-]/.test(x) ? "'" + x : x).replaceAll('"', '""') + '"';
    saveFile(
      "manifest-" + bus.id + ".csv",
      [
        "Kursi,Nama,Ranting,WhatsApp,Status,Hadir,Catatan",
        ...Object.entries(bus.seats).map(([n, p]) =>
          [
            n,
            p.name,
            p.group,
            p.phone,
            p.status,
            p.checked ? "Ya" : "Tidak",
            p.notes,
          ]
            .map(q)
            .join(","),
        ),
      ].join("\n"),
      "text/csv;charset=utf-8",
    );
  }
  function matches(p: Pax | undefined) {
    return (
      (!search ||
        (!!p &&
          `${p.name} ${p.group} ${p.phone}`
            .toLowerCase()
            .includes(search.toLowerCase()))) &&
      (filter === "all" ||
        (filter === "empty" && !p) ||
        (filter === "checked" && p?.checked) ||
        (filter === "unchecked" && p && !p.checked) ||
        p?.status === filter)
    );
  }
  const groups = all.reduce<Record<string, { total: number; checked: number }>>(
    (a, p) => {
      const g = p.group || "Tanpa kelompok";
      a[g] ??= { total: 0, checked: 0 };
      a[g].total++;
      if (p.checked) a[g].checked++;
      return a;
    },
    {},
  );
  if (auth !== "admin") return <LoginGate state={auth} message={sync} />;
  return (
    <DragBoard
      onDrop={(id, target) => {
        if (busy || conflict) return;
        try {
          if (target.startsWith("waiting")) {
            setData((d) => {
              const found = d.buses
                .flatMap((b) => Object.values(b.seats))
                .find((p) => p.id === id);
              if (!found) return d;
              return {
                ...d,
                waiting: [...d.waiting, found],
                buses: d.buses.map((b) => ({
                  ...b,
                  seats: Object.fromEntries(
                    Object.entries(b.seats).filter(([, p]) => p.id !== id),
                  ),
                })),
              };
            });
            return;
          }
          let destination = target;
          if (target.startsWith("bus:")) {
            const b = data.buses.find((b) => b.id === target.slice(4));
            const n =
              b &&
              Array.from({ length: b.capacity }, (_, i) => i + 1).find(
                (n) => !b.seats[n] && !b.blocked.includes(n),
              );
            if (!n) throw Error("Bus tujuan penuh.");
            destination = b!.id + "|" + n;
          }
          setData((d) => moveSeat(d, id, destination, true));
          setNotice("Penempatan diperbarui. Tunggu tersimpan online.");
        } catch (e) {
          setNotice((e as Error).message);
        }
      }}
    >
      <div className="app-shell">
        <aside className="sidebar">
          <a className="brand" href="/">
            <span className="brand-icon">
              <BusFront size={24} />
            </span>
            Seat<span>BUS</span>
            <small>TRIP MANAGER</small>
          </a>
          <div className="workspace">
            <span className="workspace-logo">M</span>
            <div>
              <strong>Workspace MKKS</strong>
              <small>Manajemen perjalanan</small>
            </div>
            <ShieldCheck size={16} />
          </div>
          <p className="nav-label">WORKSPACE</p>
          <button
            className={view === "denah" ? "nav-item active" : "nav-item"}
            onClick={() => setView("denah")}
          >
            <LayoutDashboard size={19} />
            Ringkasan & denah
          </button>
          <button
            className={view === "peserta" ? "nav-item active" : "nav-item"}
            onClick={() => setView("peserta")}
          >
            <Users size={19} />
            Daftar peserta <span className="nav-count">{all.length}</span>
          </button>
          <button
            className={view === "armada" ? "nav-item active" : "nav-item"}
            onClick={() => setView("armada")}
          >
            <BusFront size={19} />
            Armada bus
          </button>
          <button className="nav-item" onClick={() => setModal("recap")}>
            <MapPin size={19} />
            Rekap kelompok
          </button>
          <button
            className={view === "penginapan" ? "nav-item active" : "nav-item"}
            onClick={() => setView("penginapan")}
          >
            <BedDouble size={19} />
            Kamar penginapan
          </button>
          <button
            className={view === "tools" ? "nav-item active" : "nav-item"}
            onClick={() => setView("tools")}
          >
            <FileSpreadsheet size={19} />
            Pendaftaran & impor
          </button>
          <button
            className={view === "requests" ? "nav-item active" : "nav-item"}
            onClick={() => setView("requests")}
          >
            <ArrowRightLeft size={19} />
            Permintaan pindah{" "}
            <span className="nav-count">
              {
                (data.requests || []).filter((r) => r.status === "pending")
                  .length
              }
            </span>
          </button>
          <button
            className="nav-item"
            onClick={async () => {
              await api({ action: "logout" });
              window.location.href = "/login";
            }}
          >
            Keluar panitia
          </button>
          <div className="sidebar-bottom">
            <div className="local-note">
              <ShieldCheck size={21} />
              <strong>Perjalanan lebih teratur.</strong>
              <p>Semua peserta, kursi, dan kehadiran dalam satu tempat.</p>
            </div>
            <div className="profile">
              <span>MK</span>
              <div>
                <strong>Admin MKKS</strong>
                <small>Pengelola perjalanan</small>
              </div>
              <span className="online" />
            </div>
          </div>
        </aside>
        <main>
          <header className="topbar">
            <div className="breadcrumb">
              Workspace <ChevronRight size={14} />
              <strong>Manajemen rombongan</strong>
            </div>
            <div className="save-indicator">
              <span />
              {sync}
            </div>
          </header>
          <div className="content">
            {conflict && (
              <div className="sync-conflict">
                <strong>{sync}</strong>
                <p>
                  Unduh perubahan sebagai backup sebelum memuat ulang. Perubahan
                  belum tersimpan ke database.
                </p>
                <button
                  className="button"
                  onClick={() =>
                    saveFile(
                      "seatbus-perubahan.json",
                      JSON.stringify(data, null, 2),
                    )
                  }
                >
                  Unduh perubahan
                </button>
                <button
                  className="button"
                  onClick={() => load().catch((e) => setNotice(e.message))}
                >
                  Muat data online terbaru
                </button>
              </div>
            )}
            <div className={busy || conflict ? "editor-locked" : ""}>
              <section className="page-heading">
                <div>
                  <div className="eyebrow">SELAMAT DATANG DI SEATBUS</div>
                  <h1>
                    Perjalanan rapi, semua terakomodasi<span>.</span>
                  </h1>
                  <p>Kelola armada dan tempat duduk rombongan dengan mudah.</p>
                </div>
                <div className="heading-actions">
                  <button
                    className="button"
                    onClick={() =>
                      saveFile(
                        "seatbus-backup.json",
                        JSON.stringify(data, null, 2),
                      )
                    }
                  >
                    <Download size={16} />
                    Backup
                  </button>
                  <button
                    className="button"
                    onClick={() => file.current?.click()}
                  >
                    <Upload size={16} />
                    Restore
                  </button>
                </div>
              </section>
              <input
                ref={file}
                type="file"
                accept=".json"
                hidden
                onChange={async (e) => {
                  try {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const v = JSON.parse(
                      (await f.text()).replace(/^\uFEFF/, ""),
                    );
                    if (!valid(v)) throw Error();
                    setData(migrate(v));
                    setActive(v.buses[0].id);
                    setNotice("Backup berhasil dipulihkan");
                  } catch {
                    setNotice("File backup tidak valid");
                  }
                  e.target.value = "";
                }}
              />
              <div className="stats">
                {[
                  {
                    label: "Total armada",
                    value: data.buses.length,
                    unit: "bus",
                    icon: BusFront,
                    color: "green",
                    desc: "Siap menemani perjalanan",
                  },
                  {
                    label: "Kursi terisi",
                    value: all.length,
                    unit: `/ ${total}`,
                    icon: Armchair,
                    color: "blue",
                    desc: `${Math.round((all.length / total) * 100)}% dari total kapasitas`,
                  },
                  {
                    label: "Kursi tersedia",
                    value: total - all.length,
                    unit: "kursi",
                    icon: Users,
                    color: "orange",
                    desc: "Masih bisa bergabung",
                  },
                  {
                    label: "Sudah check-in",
                    value: all.filter((p) => p.checked).length,
                    unit: "peserta",
                    icon: CheckCheck,
                    color: "purple",
                    desc: `Dari ${all.length} peserta terdaftar`,
                  },
                ].map((s) => (
                  <div className="stat" key={s.label}>
                    <div className="stat-top">
                      <span>{s.label}</span>
                      <span className={"stat-icon " + s.color}>
                        <s.icon size={20} />
                      </span>
                    </div>
                    <div className="stat-value">
                      {s.value}
                      <small>{s.unit}</small>
                    </div>
                    <div className="stat-desc">
                      {s.label === "Sudah check-in" && (
                        <span className="tiny-dot" />
                      )}
                      {s.desc}
                    </div>
                  </div>
                ))}
              </div>
              {view === "tools" ? (
                <ParticipantTools
                  key={(data.groups || []).join("|")}
                  data={data}
                  onChange={setData}
                  reload={load}
                />
              ) : view === "requests" ? (
                <Requests data={data} reload={load} />
              ) : view === "penginapan" ? (
                <Lodging
                  stays={data.stays || []}
                  guests={[...all, ...data.waiting]
                    .filter((p) => p.id)
                    .map((p) => ({ id: p.id!, name: p.name, group: p.group }))}
                  onChange={(stays) => setData((d) => ({ ...d, stays }))}
                />
              ) : (
                <>
                  <div className="section-title">
                    <div>
                      <h2>
                        {view === "peserta"
                          ? "Daftar peserta"
                          : view === "armada"
                            ? "Armada perjalanan"
                            : "Atur rombongan Anda"}
                      </h2>
                      <p>
                        {view === "peserta"
                          ? "Cari dan kelola seluruh peserta perjalanan."
                          : "Pilih bus untuk melihat denah dan mengelola peserta."}
                      </p>
                    </div>
                    <button
                      className="button primary"
                      onClick={() => {
                        setBusForm({
                          name: "",
                          plate: "",
                          leader: "",
                          capacity: 50,
                          layout: "2-2",
                        });
                        setModal("addbus");
                      }}
                    >
                      <Plus size={17} />
                      Tambah bus
                    </button>
                  </div>
                  {view === "peserta" ? (
                    <section className="panel participant-panel">
                      <div className="search">
                        <Search size={17} />
                        <input
                          placeholder="Cari nama, kelompok, atau nomor HP..."
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                        />
                      </div>
                      <div className="table-wrap">
                        <table>
                          <thead>
                            <tr>
                              <th>Peserta</th>
                              <th>Kelompok</th>
                              <th>Bus / kursi</th>
                              <th>Status</th>
                              <th>Kehadiran</th>
                            </tr>
                          </thead>
                          <tbody>
                            {data.buses.flatMap((b) =>
                              Object.entries(b.seats)
                                .filter(([, p]) => matches(p))
                                .map(([n, p]) => (
                                  <tr
                                    key={b.id + n}
                                    onClick={() => {
                                      setActive(b.id);
                                      setSeat(+n);
                                      setPax(p);
                                      setModal("seat");
                                    }}
                                  >
                                    <td>
                                      <strong>{p.name}</strong>
                                      <small>
                                        {p.phone || "Belum ada nomor HP"}
                                      </small>
                                    </td>
                                    <td>{p.group || "—"}</td>
                                    <td>
                                      {b.name} / {n}
                                    </td>
                                    <td>
                                      <span className={"tag " + p.status}>
                                        {p.status === "paid"
                                          ? "Lunas"
                                          : p.status === "dp"
                                            ? "Belum lunas"
                                            : "Panitia"}
                                      </span>
                                    </td>
                                    <td>
                                      {p.checked
                                        ? "✓ Sudah hadir"
                                        : "Belum hadir"}
                                    </td>
                                  </tr>
                                )),
                            )}
                          </tbody>
                        </table>
                        {!all.length && (
                          <p className="empty">Belum ada peserta terdaftar.</p>
                        )}
                      </div>
                    </section>
                  ) : (
                    <div className="management">
                      <div className="fleet-column">
                        <div className="fleet-label">
                          ARMADA BUS <span>{data.buses.length} unit</span>
                        </div>
                        {data.buses.map((b, i) => {
                          const count = Object.keys(b.seats).length;
                          return (
                            <DropZone id={"bus:" + b.id} key={b.id}>
                              <button
                                className={
                                  "bus-card " +
                                  (b.id === bus.id ? "selected" : "")
                                }
                                key={b.id}
                                onClick={() => {
                                  setActive(b.id);
                                  setEditLayout(false);
                                }}
                              >
                                <div className="bus-card-top">
                                  <span className="bus-symbol">
                                    <BusFront size={23} />
                                  </span>
                                  <span className="bus-index">
                                    BUS {String(i + 1).padStart(2, "0")}
                                  </span>
                                  {b.id === bus.id && (
                                    <span className="selected-dot">✓</span>
                                  )}
                                </div>
                                <h3>{b.name}</h3>
                                <p>
                                  {b.capacity - b.blocked.length} kursi{" "}
                                  <span>•</span> {b.layout}
                                </p>
                                <div className="capacity-track">
                                  <span
                                    style={{
                                      width: `${(count / (b.capacity - b.blocked.length)) * 100}%`,
                                    }}
                                  />
                                </div>
                                <div className="bus-card-bottom">
                                  <span>
                                    <strong>{count}</strong> terisi
                                  </span>
                                  <span>
                                    {b.capacity - b.blocked.length - count}{" "}
                                    kosong
                                  </span>
                                </div>
                              </button>
                            </DropZone>
                          );
                        })}
                        <button
                          className="add-bus"
                          onClick={() => {
                            setBusForm({
                              name: "",
                              plate: "",
                              leader: "",
                              capacity: 50,
                              layout: "2-2",
                            });
                            setModal("addbus");
                          }}
                        >
                          <Plus size={18} />
                          Tambah armada
                        </button>
                        <div className="legend">
                          <h4>KETERANGAN KURSI</h4>
                          {[
                            ["empty-seat", "Kosong / tersedia"],
                            ["paid", "Lunas / terdaftar"],
                            ["dp", "DP / belum lunas"],
                            ["vip", "Panitia / koordinator"],
                            ["arrived", "Sudah check-in"],
                          ].map(([c, t]) => (
                            <div key={c}>
                              <span className={"legend-square " + c}>
                                {c === "arrived" ? "✓" : ""}
                              </span>
                              {t}
                            </div>
                          ))}
                        </div>
                        <div className="tip">
                          <span>✦</span>
                          <div>
                            <strong>Lebih cepat dengan absensi</strong>
                            <p>
                              Aktifkan mode absensi, lalu klik kursi untuk
                              menandai kehadiran.
                            </p>
                          </div>
                        </div>
                      </div>
                      <section className="panel bus-panel">
                        <div className="bus-panel-heading">
                          <div>
                            <span className="overline">DENAH TEMPAT DUDUK</span>
                            <h2>
                              {bus.name}
                              <span className="tag neutral">
                                {bus.capacity - bus.blocked.length} kursi
                              </span>
                            </h2>
                            <p>
                              <span>
                                <BusFront size={14} />
                                {bus.plate || "Plat belum diisi"}
                              </span>
                              <span>
                                <Users size={14} />
                                {bus.leader || "Koordinator belum diisi"}
                              </span>
                            </p>
                          </div>
                          <button
                            className="icon-button"
                            title="Pengaturan bus"
                            onClick={() => {
                              setBusForm({
                                name: bus.name,
                                plate: bus.plate,
                                leader: bus.leader,
                                capacity: bus.capacity,
                                layout: bus.layout,
                              });
                              setModal("editbus");
                            }}
                          >
                            <Settings2 size={19} />
                          </button>
                        </div>
                        <div className="bus-toolbar">
                          <div className="tabs">
                            <button
                              className={
                                view !== "armada" ? "tab active" : "tab"
                              }
                              onClick={() => setView("denah")}
                            >
                              <Armchair size={16} />
                              Denah kursi
                            </button>
                            <button
                              className={
                                view === "armada" ? "tab active" : "tab"
                              }
                              onClick={() => setView("armada")}
                            >
                              <Users size={16} />
                              Manifest
                            </button>
                          </div>
                          <div className="export-actions">
                            <button title="Unduh CSV" onClick={exportCSV}>
                              <Download size={15} />
                              <span>CSV</span>
                            </button>
                            <button
                              title="Cetak denah atau simpan PDF"
                              onClick={() => window.print()}
                            >
                              <Printer size={15} />
                              <span>Cetak</span>
                            </button>
                          </div>
                        </div>
                        <div className="filter-toolbar">
                          <div className="search">
                            <Search size={16} />
                            <input
                              aria-label="Cari peserta"
                              placeholder="Cari nama atau kelompok..."
                              value={search}
                              onChange={(e) => setSearch(e.target.value)}
                            />
                          </div>
                          <select
                            aria-label="Filter kursi"
                            value={filter}
                            onChange={(e) => setFilter(e.target.value)}
                          >
                            <option value="all">Semua status</option>
                            <option value="empty">Kursi kosong</option>
                            <option value="paid">Lunas</option>
                            <option value="dp">Belum lunas</option>
                            <option value="vip">Panitia</option>
                            <option value="checked">Sudah hadir</option>
                            <option value="unchecked">Belum hadir</option>
                          </select>
                          <button
                            className={"check-mode " + (mode ? "on" : "")}
                            onClick={() => {
                              setMode(!mode);
                              setEditLayout(false);
                            }}
                          >
                            <span className="switch">
                              <i />
                            </span>
                            Mode absensi
                          </button>
                        </div>
                        {view === "armada" ? (
                          <div className="table-wrap manifest">
                            <table>
                              <thead>
                                <tr>
                                  <th>Kursi</th>
                                  <th>Peserta</th>
                                  <th>Kelompok</th>
                                  <th>Hadir</th>
                                </tr>
                              </thead>
                              <tbody>
                                {Object.entries(bus.seats)
                                  .filter(([, p]) => matches(p))
                                  .map(([n, p]) => (
                                    <tr key={n} onClick={() => openSeat(+n)}>
                                      <td>{n}</td>
                                      <td>{p.name}</td>
                                      <td>{p.group || "—"}</td>
                                      <td>{p.checked ? "✓" : "—"}</td>
                                    </tr>
                                  ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <div className="map-area">
                            <div className="map-caption">
                              <span>
                                <span className="tiny-dot" />{" "}
                                {mode
                                  ? "Klik kursi untuk absensi"
                                  : editLayout
                                    ? "Klik kursi kosong untuk membuat lorong"
                                    : "Geser peserta untuk pindah / tukar kursi"}
                              </span>
                              <button
                                onClick={() => {
                                  setEditLayout(!editLayout);
                                  setMode(false);
                                }}
                              >
                                <Settings2 size={14} />
                                {editLayout ? "Selesai edit" : "Edit denah"}
                              </button>
                            </div>
                            <div className="bus-outline">
                              <div className="front-window">
                                <span>DEPAN BUS</span>
                              </div>
                              <div className="cabin">
                                <span className="door">↳ PINTU MASUK</span>
                                <span className="driver">
                                  ◉<small>DRIVER</small>
                                </span>
                              </div>
                              <div
                                className={
                                  "seat-grid " +
                                  (bus.layout === "2-3" ? "five" : "")
                                }
                                style={{
                                  gridTemplateColumns:
                                    bus.layout === "2-3"
                                      ? "1fr 1fr 26px 1fr 1fr 1fr"
                                      : "1fr 1fr 34px 1fr 1fr",
                                }}
                              >
                                {Array.from(
                                  {
                                    length: Math.ceil(
                                      bus.capacity /
                                        (bus.layout === "2-3" ? 5 : 4),
                                    ),
                                  },
                                  (_, row) => {
                                    const cols = bus.layout === "2-3" ? 5 : 4;
                                    return Array.from(
                                      { length: cols + 1 },
                                      (_, col) => {
                                        if (col === 2)
                                          return (
                                            <div
                                              className="aisle"
                                              key={`${row}-a`}
                                            >
                                              {row + 1}
                                            </div>
                                          );
                                        const n =
                                          row * cols +
                                          (col > 2 ? col - 1 : col) +
                                          1;
                                        if (n > bus.capacity)
                                          return <div key={n} />;
                                        const p = bus.seats[n];
                                        if (bus.blocked.includes(n))
                                          return (
                                            <button
                                              key={n}
                                              className="blocked"
                                              disabled={!editLayout}
                                              onClick={() => openSeat(n)}
                                              title="Lorong"
                                            >
                                              {editLayout ? "+" : "·"}
                                            </button>
                                          );
                                        return (
                                          <DragTile
                                            key={n}
                                            id={p?.id || "empty:" + bus.id + n}
                                            target={bus.id + "|" + n}
                                            enabled={
                                              !!p && !editLayout && !mode
                                            }
                                          >
                                            <button
                                              aria-label={`Kursi ${n}${p ? " " + p.name : " kosong"}`}
                                              className={
                                                "seat " +
                                                (p ? p.status : "empty-seat") +
                                                (p?.checked ? " checked" : "") +
                                                (!matches(p) ? " dimmed" : "")
                                              }
                                              onClick={() => openSeat(n)}
                                            >
                                              <div className="seat-top">
                                                <span>
                                                  {String(n).padStart(2, "0")}
                                                </span>
                                                {p?.checked ? (
                                                  <CheckCheck size={13} />
                                                ) : p?.status === "vip" ? (
                                                  <ShieldCheck size={12} />
                                                ) : null}
                                              </div>
                                              <strong>
                                                {p?.name || "Tersedia"}
                                              </strong>
                                              <small>
                                                {p?.group ||
                                                  (p
                                                    ? "Peserta"
                                                    : "Klik untuk isi")}
                                              </small>
                                              <span className="seat-base" />
                                            </button>
                                          </DragTile>
                                        );
                                      },
                                    );
                                  },
                                )}
                              </div>
                              <div className="rear">BELAKANG BUS</div>
                            </div>
                            <div className="map-summary">
                              <span>
                                <i className="paid" />
                                {occupied} terisi
                              </span>
                              <span>
                                <i className="empty-seat" />
                                {bus.capacity -
                                  bus.blocked.length -
                                  occupied}{" "}
                                tersedia
                              </span>
                              <span>
                                <CheckCheck size={14} />
                                {checked} hadir
                              </span>
                            </div>
                          </div>
                        )}
                      </section>
                    </div>
                  )}
                  <DropZone id="waiting">
                    <section className="panel waiting-panel">
                      <div className="waiting-heading">
                        <div className="waiting-icon">
                          <Clock size={21} />
                        </div>
                        <div>
                          <h3>
                            Daftar tunggu <span>{data.waiting.length}</span>
                          </h3>
                          <p>Peserta yang belum mendapatkan kursi.</p>
                        </div>
                        <div className="waiting-actions">
                          <button
                            className="button"
                            disabled={!data.waiting.length}
                            onClick={autoAssign}
                          >
                            <ArrowRightLeft size={15} />
                            Alokasikan otomatis
                          </button>
                          <button
                            className="button"
                            onClick={() => {
                              setPax(blank());
                              setModal("waiting");
                            }}
                          >
                            <Plus size={16} />
                            Tambah peserta
                          </button>
                        </div>
                      </div>
                      {data.waiting.length ? (
                        <div className="waiting-list">
                          {data.waiting.map((p, i) => (
                            <DragTile
                              key={p.id || i}
                              id={p.id!}
                              target={"waiting:" + p.id}
                            >
                              <div>
                                <span className="avatar">
                                  {p.name.slice(0, 1)}
                                </span>
                                <strong>
                                  {p.name}
                                  <small>{p.group || "Tanpa kelompok"}</small>
                                </strong>
                                <button
                                  className="icon-button"
                                  aria-label={`Hapus ${p.name}`}
                                  onClick={() =>
                                    setData((d) => ({
                                      ...d,
                                      waiting: d.waiting.filter(
                                        (_, j) => j !== i,
                                      ),
                                    }))
                                  }
                                >
                                  <X size={16} />
                                </button>
                              </div>
                            </DragTile>
                          ))}
                        </div>
                      ) : (
                        <div className="waiting-empty">
                          <span>
                            <CheckCheck size={20} />
                          </span>
                          <div>
                            <strong>
                              Semua peserta sudah mendapatkan tempat.
                            </strong>
                            <p>
                              Peserta baru yang belum mendapat kursi akan muncul
                              di sini.
                            </p>
                          </div>
                        </div>
                      )}
                    </section>
                  </DropZone>
                </>
              )}
              <footer>
                <span>
                  SeatBUS <span>•</span> Setiap kursi, satu cerita perjalanan.
                </span>
                <span>Data tersimpan online · khusus panitia</span>
              </footer>
            </div>
          </div>
        </main>
        {notice && (
          <div className="toast">
            <CheckCheck size={18} />
            {notice}
          </div>
        )}
        {modal && (
          <div className="modal-backdrop" onClick={() => setModal(null)}>
            <section className="modal" onClick={(e) => e.stopPropagation()}>
              <div className="modal-heading">
                <div>
                  <span className="overline">SEATBUS · KELOLA DATA</span>
                  <h2>
                    {modal === "seat"
                      ? `Kursi ${String(seat).padStart(2, "0")}`
                      : modal === "waiting"
                        ? "Tambah daftar tunggu"
                        : modal === "recap"
                          ? "Rekap kelompok"
                          : modal === "move"
                            ? "Pindah / tukar kursi"
                            : modal === "delete"
                              ? "Hapus armada?"
                              : modal === "addbus"
                                ? "Tambah armada bus"
                                : "Pengaturan bus"}
                  </h2>
                </div>
                <button className="icon-button" onClick={() => setModal(null)}>
                  <X size={21} />
                </button>
              </div>
              {["seat", "waiting"].includes(modal) ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    storePax();
                  }}
                >
                  <label>
                    Nama lengkap peserta *
                    <input
                      autoFocus
                      required
                      value={pax.name}
                      onChange={(e) => setPax({ ...pax, name: e.target.value })}
                      placeholder="Masukkan nama peserta"
                    />
                  </label>
                  <div className="form-row">
                    <label>
                      Asal / kelompok
                      <select
                        required
                        value={pax.group}
                        onChange={(e) =>
                          setPax({ ...pax, group: e.target.value })
                        }
                      >
                        <option value="">Pilih kelompok</option>
                        {[
                          ...new Set([
                            ...(data.groups || []),
                            ...(pax.group ? [pax.group] : []),
                          ]),
                        ].map((g) => (
                          <option key={g}>{g}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Nomor WhatsApp
                      <input
                        type="tel"
                        value={pax.phone}
                        onChange={(e) =>
                          setPax({ ...pax, phone: e.target.value })
                        }
                        placeholder="08xxxxxxxxxx"
                      />
                    </label>
                  </div>
                  <label>
                    Status peserta
                    <select
                      value={pax.status}
                      onChange={(e) =>
                        setPax({ ...pax, status: e.target.value })
                      }
                    >
                      <option value="paid">Lunas / terdaftar</option>
                      <option value="dp">DP / belum lunas</option>
                      <option value="vip">Panitia / koordinator</option>
                    </select>
                  </label>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={pax.checked}
                      onChange={(e) =>
                        setPax({ ...pax, checked: e.target.checked })
                      }
                    />
                    Sudah hadir / check-in
                  </label>
                  <label>
                    Catatan
                    <textarea
                      value={pax.notes}
                      onChange={(e) =>
                        setPax({ ...pax, notes: e.target.value })
                      }
                      placeholder="Kebutuhan khusus atau catatan perjalanan"
                    />
                  </label>
                  {modal === "seat" && seat && bus.seats[seat] && (
                    <div className="seat-actions">
                      <button
                        type="button"
                        className="button"
                        onClick={() => {
                          setTarget("");
                          setModal("move");
                        }}
                      >
                        <ArrowRightLeft size={15} />
                        Pindah / tukar
                      </button>
                      <button
                        type="button"
                        className="button"
                        onClick={() => removeSeat(true)}
                      >
                        Ke daftar tunggu
                      </button>
                      <button
                        type="button"
                        className="button danger"
                        onClick={() => removeSeat()}
                      >
                        <Trash2 size={15} />
                        Kosongkan
                      </button>
                    </div>
                  )}
                  <div className="modal-footer">
                    <button
                      type="button"
                      className="button"
                      onClick={() => setModal(null)}
                    >
                      Batal
                    </button>
                    <button className="button primary" type="submit">
                      Simpan peserta
                    </button>
                  </div>
                </form>
              ) : modal === "addbus" || modal === "editbus" ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (modal === "editbus") {
                      const max = Math.max(
                        0,
                        ...Object.keys(bus.seats).map(Number),
                      );
                      if (busForm.capacity < max)
                        return setNotice(
                          `Kapasitas minimal ${max}; pindahkan peserta di kursi terakhir dahulu.`,
                        );
                      updateBus((b) => ({
                        ...b,
                        ...busForm,
                        blocked: b.blocked.filter((n) => n <= busForm.capacity),
                      }));
                    } else {
                      const id = crypto.randomUUID();
                      setData((d) => ({
                        ...d,
                        buses: [
                          ...d.buses,
                          { ...busForm, id, seats: {}, blocked: [] },
                        ],
                      }));
                      setActive(id);
                    }
                    setModal(null);
                  }}
                >
                  <label>
                    Nama bus *
                    <input
                      required
                      autoFocus
                      value={busForm.name}
                      onChange={(e) =>
                        setBusForm({ ...busForm, name: e.target.value })
                      }
                      placeholder="Contoh: Rombongan Utama"
                    />
                  </label>
                  <div className="form-row">
                    <label>
                      Plat nomor / PO
                      <input
                        value={busForm.plate}
                        onChange={(e) =>
                          setBusForm({ ...busForm, plate: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Koordinator
                      <input
                        value={busForm.leader}
                        onChange={(e) =>
                          setBusForm({ ...busForm, leader: e.target.value })
                        }
                      />
                    </label>
                  </div>
                  <div className="form-row">
                    <label>
                      Kapasitas kursi
                      <input
                        type="number"
                        min="1"
                        max="80"
                        required
                        value={busForm.capacity}
                        onChange={(e) =>
                          setBusForm({ ...busForm, capacity: +e.target.value })
                        }
                      />
                    </label>
                    <label>
                      Konfigurasi
                      <select
                        value={busForm.layout}
                        onChange={(e) =>
                          setBusForm({ ...busForm, layout: e.target.value })
                        }
                      >
                        <option value="2-2">2 – 2</option>
                        <option value="2-3">2 – 3</option>
                      </select>
                    </label>
                  </div>
                  <div className="preset-row">
                    Preset:{" "}
                    {[34, 35, 50].map((n) => (
                      <button
                        type="button"
                        className="button"
                        key={n}
                        onClick={() => setBusForm({ ...busForm, capacity: n })}
                      >
                        {n} kursi
                      </button>
                    ))}
                  </div>
                  <div className="modal-footer">
                    {modal === "editbus" && data.buses.length > 1 && (
                      <button
                        type="button"
                        className="button danger"
                        onClick={() => setModal("delete")}
                      >
                        Hapus bus
                      </button>
                    )}
                    <button className="button primary">Simpan bus</button>
                  </div>
                </form>
              ) : modal === "recap" ? (
                <>
                  <table>
                    <thead>
                      <tr>
                        <th>Kelompok</th>
                        <th>Peserta</th>
                        <th>Hadir</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(groups).map(([g, v]) => (
                        <tr key={g}>
                          <td>{g}</td>
                          <td>{v.total}</td>
                          <td>{v.checked}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!all.length && <p className="empty">Belum ada peserta.</p>}
                </>
              ) : modal === "move" ? (
                <>
                  <p>
                    Pilih tujuan. Jika sudah terisi, kedua peserta akan bertukar
                    kursi.
                  </p>
                  <select
                    className="move-select"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                  >
                    <option value="">Pilih kursi tujuan</option>
                    {data.buses.flatMap((b) =>
                      Array.from({ length: b.capacity }, (_, i) => i + 1)
                        .filter(
                          (n) =>
                            !b.blocked.includes(n) &&
                            !(b.id === bus.id && n === seat),
                        )
                        .map((n) => (
                          <option key={b.id + n} value={`${b.id}|${n}`}>
                            {b.name} — {n}{" "}
                            {b.seats[n] ? `(${b.seats[n].name})` : "(kosong)"}
                          </option>
                        )),
                    )}
                  </select>
                  <div className="modal-footer">
                    <button
                      className="button primary"
                      disabled={!target}
                      onClick={() => {
                        const [id, n] = target.split("|");
                        const source = bus.seats[seat!];
                        const dest = data.buses.find((b) => b.id === id)!.seats[
                          n
                        ];
                        setData((d) => ({
                          ...d,
                          buses: d.buses.map((b) => {
                            const seats = { ...b.seats };
                            if (b.id === bus.id) {
                              if (dest) seats[seat!] = dest;
                              else delete seats[seat!];
                            }
                            if (b.id === id) seats[n] = source;
                            return { ...b, seats };
                          }),
                        }));
                        setModal(null);
                        setNotice("Kursi berhasil dipindahkan");
                      }}
                    >
                      Pindahkan peserta
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p>
                    Bus <strong>{bus.name}</strong> akan dihapus. Semua
                    pesertanya dipindahkan ke daftar tunggu.
                  </p>
                  <div className="modal-footer">
                    <button className="button" onClick={() => setModal(null)}>
                      Batal
                    </button>
                    <button
                      className="button danger"
                      onClick={() => {
                        const remaining = data.buses.filter(
                          (b) => b.id !== bus.id,
                        );
                        setData((d) => ({
                          ...d,
                          buses: remaining,
                          waiting: [...d.waiting, ...Object.values(bus.seats)],
                        }));
                        setActive(remaining[0].id);
                        setModal(null);
                      }}
                    >
                      Hapus & pindahkan peserta
                    </button>
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </DragBoard>
  );
}
