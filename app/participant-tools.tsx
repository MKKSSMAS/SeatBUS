"use client";
import { useRef, useState } from "react";
import readXlsxFile from "read-excel-file/browser";
import writeXlsxFile from "write-excel-file/browser";
import { Data, Pax, valid, migrate } from "../lib/model";
import { duplicate, people } from "../lib/moves";
import { api } from "./cloud";
type Props = {
  data: Data;
  onChange: (d: Data) => void;
  reload: () => Promise<void>;
};
export default function ParticipantTools({ data, onChange, reload }: Props) {
  const [groups, setGroups] = useState((data.groups || []).join("\n"));
  const [preview, setPreview] = useState<Pax[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState("");
  const [participant, setParticipant] = useState("");
  async function template() {
    await writeXlsxFile(
      [
        [
          { value: "Nama", type: String },
          { value: "WhatsApp", type: String },
          { value: "Kelompok", type: String },
          { value: "Catatan", type: String },
        ],
        [
          { value: "Contoh Peserta", type: String },
          { value: "081234567890", type: String },
          { value: (data.groups || [])[0] || "Umum", type: String },
          { value: "", type: String },
        ],
      ],
      {},
    ).toFile("template-peserta-seatbus.xlsx");
  }
  async function parse(f: File) {
    setErrors([]);
    setPreview([]);
    setMessage("");
    if (f.size > 5_000_000) return setErrors(["File maksimal 5 MB."]);
    try {
      const sheets = await readXlsxFile(f);
      const rows = sheets[0]?.data || [];
      if (rows.length > 1001)
        return setErrors(["Maksimal 1000 peserta per impor."]);
      const header =
        rows[0]?.map((c) =>
          String(c || "")
            .trim()
            .toLowerCase(),
        ) || [];
      const col = (...keys: string[]) =>
        header.findIndex((h) => keys.includes(h));
      const name = col("nama", "nama lengkap"),
        phone = col("whatsapp", "nomor hp", "hp"),
        group = col("kelompok", "asal", "ranting"),
        notes = col("catatan");
      if ([name, phone, group].some((i) => i < 0))
        return setErrors([
          "Kolom wajib: Nama, WhatsApp, Kelompok. Gunakan template yang disediakan.",
        ]);
      const incoming: Pax[] = [],
        issues: string[] = [];
      rows.slice(1).forEach((row, i) => {
        if (row.every((c) => c === null || c === "")) return;
        const p: Pax = {
          id: crypto.randomUUID(),
          name: String(row[name] || "").trim(),
          phone: String(row[phone] || "").trim(),
          group: String(row[group] || "").trim(),
          notes: notes < 0 ? "" : String(row[notes] || ""),
          status: "dp",
          checked: false,
        };
        if (p.name.length < 2 || p.name.length > 100)
          issues.push(`Baris ${i + 2}: nama tidak valid.`);
        else if (!/^\+?[\d\s()-]{8,20}$/.test(p.phone))
          issues.push(
            `Baris ${i + 2}: WhatsApp tidak valid. Format kolom sebagai teks agar angka 0 tetap ada.`,
          );
        else if (!(data.groups || []).includes(p.group))
          issues.push(
            `Baris ${i + 2}: kelompok "${p.group}" belum ditentukan panitia.`,
          );
        else if ([...people(data), ...incoming].some((x) => duplicate(x, p)))
          issues.push(
            `Baris ${i + 2}: ${p.name} sudah ada atau duplikat dalam file.`,
          );
        else incoming.push(p);
      });
      setPreview(incoming);
      setErrors(issues);
    } catch {
      setErrors(["File Excel tidak dapat dibaca. Gunakan format .xlsx."]);
    }
  }
  return (
    <section className="participant-tools">
      <div className="panel tools-card">
        <h2>Pendaftaran peserta</h2>
        <p>
          Bagikan link ini. Peserta mengisi data dan memilih kursi serta kamar
          yang tersedia.
        </p>
        <div className="link-box">
          <input
            readOnly
            value={
              typeof window !== "undefined"
                ? window.location.origin + "/daftar"
                : "/daftar"
            }
          />
          <button
            className="button"
            onClick={() =>
              navigator.clipboard
                .writeText(window.location.origin + "/daftar")
                .then(() => setMessage("Link pendaftaran disalin."))
            }
          >
            Salin link
          </button>
        </div>
        <h3>Terbitkan ulang link portal peserta</h3>
        <p>
          Link pribadi digunakan untuk memantau dan mengajukan pindah. Link baru
          menggantikan link lama.
        </p>
        <select
          aria-label="Peserta untuk link portal"
          value={participant}
          onChange={(e) => setParticipant(e.target.value)}
        >
          <option value="">Pilih peserta</option>
          {people(data).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.group}
            </option>
          ))}
        </select>
        <button
          className="button"
          disabled={!participant || busy}
          onClick={async () => {
            setBusy(true);
            try {
              const v = await api({ action: "issueLink", id: participant });
              setLink(window.location.origin + "/daftar#" + v.token);
            } catch (e) {
              setMessage((e as Error).message);
            }
            setBusy(false);
          }}
        >
          Buat link pribadi
        </button>
        {link && (
          <div className="link-box">
            <input readOnly value={link} />
            <button
              className="button"
              onClick={() => navigator.clipboard.writeText(link)}
            >
              Salin
            </button>
          </div>
        )}
      </div>
      <div className="panel tools-card">
        <h2>Asal / kelompok</h2>
        <p>
          Satu pilihan per baris. Pilihan ini berlaku pada formulir peserta dan
          impor Excel.
        </p>
        <textarea
          aria-label="Daftar kelompok"
          value={groups}
          onChange={(e) => setGroups(e.target.value)}
        />
        <button
          className="button primary"
          onClick={() => {
            const next = [
              ...new Set(
                groups
                  .split("\n")
                  .map((g) => g.trim())
                  .filter(Boolean),
              ),
            ];
            if (
              !next.length ||
              next.length > 100 ||
              next.some((g) => g.length > 100)
            )
              return setMessage(
                "Isi 1–100 kelompok, maksimal 100 karakter per kelompok.",
              );
            onChange({ ...data, groups: next });
            setMessage("Pilihan kelompok diperbarui.");
          }}
        >
          Simpan kelompok
        </button>
      </div>
      <div className="panel tools-card">
        <h2>Impor Excel</h2>
        <p>
          Peserta masuk daftar tunggu dengan status belum lunas. Semua baris
          diperiksa sebelum diimpor.
        </p>
        <div className="tools-actions">
          <button className="button" onClick={template}>
            Unduh template .xlsx
          </button>
          <button
            className="button primary"
            onClick={() => file.current?.click()}
          >
            Pilih file Excel
          </button>
        </div>
        <input
          ref={file}
          hidden
          type="file"
          accept=".xlsx"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) parse(f);
            e.target.value = "";
          }}
        />
        {!!errors.length && (
          <div className="import-errors" role="alert">
            <strong>
              {errors.length} masalah. Perbaiki file sebelum impor.
            </strong>
            <ul>
              {errors.slice(0, 30).map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        )}
        {!!preview.length && (
          <>
            <h3>{preview.length} peserta valid</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>WhatsApp</th>
                    <th>Kelompok</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.slice(0, 20).map((p) => (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td>{p.phone}</td>
                      <td>{p.group}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              className="button primary"
              disabled={!!errors.length}
              onClick={() => {
                if (
                  preview.some((p) => people(data).some((x) => duplicate(x, p)))
                )
                  return setMessage(
                    "Data telah berubah. Baca ulang file untuk memeriksa duplikat.",
                  );
                onChange({ ...data, waiting: [...data.waiting, ...preview] });
                setPreview([]);
                setMessage(
                  "Peserta ditambahkan. Tunggu indikator Tersimpan online.",
                );
              }}
            >
              Impor {preview.length} peserta
            </button>
          </>
        )}
      </div>
      <div className="panel tools-card">
        <h2>Migrasi data perangkat ini</h2>
        <p>
          Data versi lama tetap tersedia di browser asal. Migrasi hanya
          diizinkan jika database online belum berisi peserta, kamar, atau
          permintaan.
        </p>
        <button
          className="button"
          disabled={
            people(data).length > 0 ||
            (data.stays || []).length > 0 ||
            (data.requests || []).length > 0
          }
          onClick={() => {
            try {
              const raw = localStorage.getItem("seatbus-v1");
              if (!raw) throw Error("Tidak ada data lokal pada browser ini.");
              const local = JSON.parse(raw);
              if (!valid(local)) throw Error("Data lokal tidak valid.");
              const next = migrate(local);
              next.groups = [
                ...new Set([
                  ...people(next)
                    .map((p) => p.group)
                    .filter(Boolean),
                  "Umum",
                ]),
              ];
              onChange(next);
              setMessage(
                "Data lokal dimigrasikan. Tunggu indikator Tersimpan online.",
              );
            } catch (e) {
              setMessage((e as Error).message);
            }
          }}
        >
          Migrasikan data lokal
        </button>
      </div>
      {message && (
        <p role="status" className="tools-message">
          {message}
        </p>
      )}
    </section>
  );
}
