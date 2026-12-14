import type { Stay, Room } from "../app/lodging";
export type MoveRequest = {
  id: string;
  paxId: string;
  kind: "seat" | "room";
  target: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
};
export type Pax = {
  id?: string;
  name: string;
  group: string;
  phone: string;
  status: string;
  notes: string;
  checked: boolean;
};
export type Bus = {
  id: string;
  name: string;
  plate: string;
  leader: string;
  capacity: number;
  layout: string;
  seats: Record<string, Pax>;
  blocked: number[];
};
export type Data = {
  buses: Bus[];
  waiting: Pax[];
  stays?: Stay[];
  groups?: string[];
  requests?: MoveRequest[];
};
export function validStays(value: unknown): value is Stay[] {
  if (!Array.isArray(value)) return false;
  const ids = new Set<string>();
  const guests = new Set<string>();
  return value.every((s) => {
    if (!s || typeof s.id !== "string" || ids.has(s.id)) return false;
    ids.add(s.id);
    return (
      ["name", "address", "checkIn", "checkOut"].every(
        (k) => typeof s[k] === "string",
      ) &&
      ["Hotel", "Vila", "Losmen"].includes(s.type) &&
      (!s.checkIn || /^\d{4}-\d{2}-\d{2}$/.test(s.checkIn)) &&
      (!s.checkOut || /^\d{4}-\d{2}-\d{2}$/.test(s.checkOut)) &&
      (!s.checkIn || !s.checkOut || s.checkOut >= s.checkIn) &&
      Array.isArray(s.rooms) &&
      s.rooms.every((r: Room) => {
        if (!r || typeof r.id !== "string" || ids.has(r.id)) return false;
        ids.add(r.id);
        return (
          typeof r.name === "string" &&
          typeof r.notes === "string" &&
          Number.isInteger(r.capacity) &&
          r.capacity > 0 &&
          r.capacity <= 100 &&
          Array.isArray(r.guests) &&
          r.guests.length <= r.capacity &&
          r.guests.every((id) => {
            if (typeof id !== "string" || guests.has(id)) return false;
            guests.add(id);
            return true;
          })
        );
      })
    );
  });
}
export function valid(v: unknown): v is Data {
  if (!v || typeof v !== "object") return false;
  const d = v as Data;
  const paxValid = (p: Pax) =>
    p &&
    (p.id === undefined || typeof p.id === "string") &&
    ["name", "group", "phone", "notes"].every(
      (k) => typeof p[k as keyof Pax] === "string",
    ) &&
    ["paid", "dp", "vip"].includes(p.status) &&
    typeof p.checked === "boolean";
  return (
    (d.groups === undefined ||
      (Array.isArray(d.groups) &&
        d.groups.length <= 100 &&
        d.groups.every(
          (g) => typeof g === "string" && g.length > 0 && g.length <= 100,
        ))) &&
    (d.requests === undefined ||
      (Array.isArray(d.requests) &&
        d.requests.length <= 10000 &&
        d.requests.every(
          (r) =>
            r &&
            typeof r.id === "string" &&
            typeof r.paxId === "string" &&
            ["seat", "room"].includes(r.kind) &&
            typeof r.target === "string" &&
            typeof r.reason === "string" &&
            r.reason.length <= 500 &&
            ["pending", "approved", "rejected"].includes(r.status) &&
            typeof r.createdAt === "string",
        ))) &&
    (d.stays === undefined || validStays(d.stays)) &&
    Array.isArray(d.buses) &&
    d.buses.length > 0 &&
    Array.isArray(d.waiting) &&
    d.waiting.every(paxValid) &&
    new Set(d.buses.map((b) => b.id)).size === d.buses.length &&
    d.buses.every(
      (b) =>
        typeof b.id === "string" &&
        typeof b.name === "string" &&
        typeof b.plate === "string" &&
        typeof b.leader === "string" &&
        Number.isInteger(b.capacity) &&
        b.capacity > 0 &&
        b.capacity <= 80 &&
        ["2-2", "2-3"].includes(b.layout) &&
        Array.isArray(b.blocked) &&
        b.blocked.every(
          (n) => Number.isInteger(n) && n > 0 && n <= b.capacity,
        ) &&
        b.seats &&
        typeof b.seats === "object" &&
        Object.entries(b.seats).every(
          ([n, p]) =>
            Number.isInteger(+n) &&
            +n > 0 &&
            +n <= b.capacity &&
            !b.blocked.includes(+n) &&
            paxValid(p),
        ),
    )
  );
}

export function migrate(d: Data): Data {
  const seen = new Set<string>();
  const withId = (p: Pax) => {
    const id = p.id && !seen.has(p.id) ? p.id : crypto.randomUUID();
    seen.add(id);
    return { ...p, id };
  };
  return {
    ...d,
    groups: d.groups || [
      ...new Set(
        [...d.buses.flatMap((b) => Object.values(b.seats)), ...d.waiting]
          .map((p) => p.group)
          .filter(Boolean)
          .concat("Umum"),
      ),
    ],
    requests: d.requests || [],
    stays: d.stays || [],
    buses: d.buses.map((b) => ({
      ...b,
      seats: Object.fromEntries(
        Object.entries(b.seats).map(([n, p]) => [n, withId(p)]),
      ),
    })),
    waiting: d.waiting.map(withId),
  };
}

export function emptyData(): Data {
  return {
    buses: [
      {
        id: "bus-1",
        name: "Bus 1",
        plate: "",
        leader: "",
        capacity: 50,
        layout: "2-2",
        seats: {},
        blocked: [],
      },
    ],
    waiting: [],
    stays: [],
    groups: ["Umum"],
    requests: [],
  };
}
