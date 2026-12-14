import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyData, migrate, valid, Pax, Data } from "../lib/model";
import { moveSeat, moveRoom, duplicate } from "../lib/moves";
const p = (id: string): Pax => ({
  id,
  name: "Peserta " + id,
  phone: "0812345678" + id,
  group: "Umum",
  status: "dp",
  checked: false,
  notes: "",
});
function fixture() {
  const d = emptyData();
  d.buses[0].seats = { "1": p("a"), "2": p("b") };
  d.waiting = [p("c")];
  d.stays = [
    {
      id: "s",
      type: "Vila",
      name: "Vila",
      address: "",
      checkIn: "",
      checkOut: "",
      rooms: [
        { id: "r1", name: "101", capacity: 1, notes: "", guests: ["a"] },
        { id: "r2", name: "102", capacity: 1, notes: "", guests: ["b"] },
        { id: "r3", name: "103", capacity: 2, notes: "", guests: [] },
      ],
    },
  ];
  return d;
}
test("panitia dapat menukar kursi tanpa kehilangan peserta dan kamar", () => {
  const d = fixture();
  const result = moveSeat(d, "a", "bus-1|2", true);
  assert.equal(result.buses[0].seats[2].id, "a");
  assert.equal(result.buses[0].seats[1].id, "b");
  assert.deepEqual(result.stays, d.stays);
  assert.equal(d.buses[0].seats[1].id, "a");
});
test("peserta tidak bisa mengambil kursi terisi atau lorong", () => {
  const d = fixture();
  assert.throws(() => moveSeat(d, "c", "bus-1|1"), /terisi/);
  d.buses[0].blocked = [3];
  assert.throws(() => moveSeat(d, "c", "bus-1|3"), /tidak valid/);
  assert.throws(() => moveSeat(d, "c", "bus-1|99"), /tidak valid/);
});
test("pindah antarbus dan daftar tunggu menjaga identitas", () => {
  const d = fixture();
  d.buses.push({ ...d.buses[0], id: "bus-2", seats: {} });
  const next = moveSeat(d, "a", "bus-2|4");
  assert.equal(next.buses[0].seats[1], undefined);
  assert.equal(next.buses[1].seats[4].id, "a");
  const assigned = moveSeat(next, "c", "bus-2|5");
  assert.equal(assigned.waiting.length, 0);
  assert.equal(assigned.buses[1].seats[5].id, "c");
});
test("kamar penuh ditolak dan satu peserta hanya satu kamar", () => {
  const d = fixture();
  assert.throws(() => moveRoom(d, "a", "r2"), /penuh/);
  const next = moveRoom(d, "a", "r3");
  assert.deepEqual(next.stays![0].rooms[0].guests, []);
  assert.deepEqual(next.stays![0].rooms[2].guests, ["a"]);
  assert.ok(valid(next));
});
test("tujuan yang menjadi penuh sebelum persetujuan tetap ditolak", () => {
  let d = fixture();
  d = moveSeat(d, "c", "bus-1|3");
  assert.throws(() => moveSeat(d, "a", "bus-1|3"), /terisi/);
  d = moveRoom(d, "c", "r3");
  d.stays![0].rooms[2].capacity = 1;
  assert.throws(() => moveRoom(d, "a", "r3"), /penuh/);
});
test("backup lama memperoleh identitas dan kelompok tanpa kehilangan data", () => {
  const d = fixture();
  delete d.buses[0].seats[1].id;
  delete d.groups;
  const next = migrate(d);
  assert.ok(next.buses[0].seats[1].id);
  assert.ok(next.groups!.includes("Umum"));
  assert.deepEqual(migrate(next), next);
  assert.ok(valid(next));
});
test("backup kamar penghuni ganda dan requests palsu ditolak", () => {
  const d = fixture();
  d.stays![0].rooms[1].guests = ["a"];
  assert.equal(valid(d), false);
  const d2 = fixture();
  d2.requests = [{ id: "a", paxId: "a", kind: "invalid" } as any];
  assert.equal(valid(d2), false);
});
test("duplikat mendeteksi nomor lokal dan internasional", () => {
  assert.ok(
    duplicate(
      { ...p("a"), phone: "0812 3456 7890" },
      { ...p("b"), phone: "+62 81234567890" },
    ),
  );
  assert.equal(
    duplicate(
      { ...p("a"), phone: "081200000001" },
      { ...p("b"), phone: "081200000002" },
    ),
    false,
  );
});
