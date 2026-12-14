import type { Data, Pax } from "./model";
export function people(d: Data) {
  return [...d.buses.flatMap((b) => Object.values(b.seats)), ...d.waiting];
}
export function moveSeat(
  d: Data,
  paxId: string,
  target: string,
  swap = false,
): Data {
  const [busId, n] = target.split("|");
  const dest = d.buses.find((b) => b.id === busId);
  if (
    !dest ||
    !Number.isInteger(+n) ||
    +n < 1 ||
    +n > dest.capacity ||
    dest.blocked.includes(+n)
  )
    throw Error("Kursi tujuan tidak valid.");
  const person = people(d).find((p) => p.id === paxId);
  if (!person) throw Error("Peserta tidak ditemukan.");
  const existing = dest.seats[n];
  if (existing?.id === paxId) return d;
  if (existing && !swap) throw Error("Kursi tujuan sudah terisi.");
  let origin: { bus: string; n: string } | undefined;
  for (const b of d.buses)
    for (const [seat, p] of Object.entries(b.seats))
      if (p.id === paxId) origin = { bus: b.id, n: seat };
  const buses = d.buses.map((b) => {
    const seats = { ...b.seats };
    if (origin?.bus === b.id) {
      if (existing) seats[origin.n] = existing;
      else delete seats[origin.n];
    }
    if (b.id === busId) seats[n] = person;
    return { ...b, seats };
  });
  const waiting = d.waiting.filter((p) => p.id !== paxId);
  if (existing && !origin) waiting.push(existing);
  return { ...d, buses, waiting };
}
export function moveRoom(d: Data, paxId: string, target: string): Data {
  if (!people(d).some((p) => p.id === paxId))
    throw Error("Peserta tidak ditemukan.");
  const dest = d.stays?.flatMap((s) => s.rooms).find((r) => r.id === target);
  if (!dest) throw Error("Kamar tujuan tidak ditemukan.");
  if (dest.guests.includes(paxId)) return d;
  const ids = new Set(people(d).map((p) => p.id));
  if (dest.guests.filter((id) => ids.has(id)).length >= dest.capacity)
    throw Error("Kamar tujuan sudah penuh.");
  return {
    ...d,
    stays: d.stays!.map((s) => ({
      ...s,
      rooms: s.rooms.map((r) => ({
        ...r,
        guests:
          r.id === target
            ? [...r.guests.filter((id) => ids.has(id)), paxId]
            : r.guests.filter((id) => id !== paxId),
      })),
    })),
  };
}
export function normalizePhone(s: string) {
  const digits = s.replace(/\D/g, "");
  return digits.startsWith("62") ? "0" + digits.slice(2) : digits;
}
export function duplicate(a: Pax, b: Pax) {
  return a.phone && b.phone
    ? normalizePhone(a.phone) === normalizePhone(b.phone)
    : a.name.trim().toLowerCase() === b.name.trim().toLowerCase() &&
        a.group.trim().toLowerCase() === b.group.trim().toLowerCase();
}
