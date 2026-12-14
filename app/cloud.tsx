"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Data, emptyData, migrate } from "../lib/model";
export async function api(body: unknown) {
  const r = await fetch("/api/manage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const v = await r.json();
  if (!r.ok)
    throw Object.assign(Error(v.error || "Permintaan gagal"), {
      status: r.status,
    });
  return v;
}
export function useCloud() {
  const [data, setData] = useState<Data>(emptyData);
  const [ready, setReady] = useState(false);
  const [auth, setAuth] = useState<"loading" | "login" | "setup" | "admin">(
    "loading",
  );
  const [sync, setSync] = useState("Memuat data online...");
  const [conflict, setConflict] = useState(false);
  const rev = useRef(0),
    current = useRef(data),
    dirty = useRef(false),
    saving = useRef(false);
  const alive = useRef(true);
  const load = useCallback(async () => {
    const r = await fetch("/api/manage", { cache: "no-store" });
    const v = await r.json();
    if (!v.configured) {
      setAuth("setup");
      return;
    }
    if (r.status === 401) {
      setAuth("login");
      return;
    }
    if (!r.ok) throw Error(v.error);
    const d = migrate(v.data);
    current.current = d;
    rev.current = v.revision;
    dirty.current = false;
    setData(d);
    setAuth("admin");
    setReady(true);
    setConflict(false);
    setSync("Tersimpan online");
  }, []);
  useEffect(() => {
    alive.current = true;
    load().catch((e) => setSync(e.message));
    return () => {
      alive.current = false;
    };
  }, [load]);
  const update = useCallback(
    (fn: React.SetStateAction<Data>) => {
      if (saving.current || conflict || auth !== "admin") return;
      const next = typeof fn === "function" ? fn(current.current) : fn;
      current.current = next;
      dirty.current = true;
      setData(next);
      setSync("Perubahan belum tersimpan");
    },
    [auth, conflict],
  );
  useEffect(() => {
    if (!ready || !dirty.current || conflict) return;
    const timer = setTimeout(async () => {
      saving.current = true;
      setSync("Menyimpan online...");
      try {
        const v = await api({
          action: "save",
          revision: rev.current,
          data: current.current,
        });
        rev.current = v.revision;
        dirty.current = false;
        setSync("Tersimpan online");
      } catch (e) {
        setConflict(true);
        setSync((e as Error).message);
        if ((e as { status: number }).status === 401) setAuth("login");
      } finally {
        saving.current = false;
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [data, ready, conflict]);
  useEffect(() => {
    if (!ready) return;
    const timer = setInterval(async () => {
      if (
        dirty.current ||
        saving.current ||
        document.visibilityState !== "visible"
      )
        return;
      try {
        await load();
      } catch {}
    }, 10000);
    const before = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", before);
    return () => {
      clearInterval(timer);
      window.removeEventListener("beforeunload", before);
    };
  }, [ready, load]);
  return {
    data,
    setData: update,
    ready,
    auth,
    sync,
    conflict,
    load,
    busy: sync === "Menyimpan online...",
  };
}
export function LoginGate({
  state,
  message,
}: {
  state: string;
  message: string;
}) {
  return (
    <div className="auth-screen">
      <section className="panel auth-card">
        <span className="brand">SeatBUS</span>
        <h1>
          {state === "setup"
            ? "Penyimpanan online belum aktif"
            : state === "loading"
              ? "Menghubungkan..."
              : "Akses panitia"}
        </h1>
        <p>
          {state === "setup"
            ? "Database dan password panitia perlu dikonfigurasi oleh pengelola."
            : state === "loading"
              ? message
              : "Login untuk mengelola peserta, bus, kamar, dan permintaan pindah."}
        </p>
        {state === "login" && <LoginForm />}
        <a className="button" href="/daftar">
          Pendaftaran & portal peserta →
        </a>
      </section>
    </div>
  );
}
function LoginForm() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await api({
            action: "login",
            password: new FormData(e.currentTarget).get("password"),
          });
          window.location.href = "/";
        } catch (e) {
          setError((e as Error).message);
          setBusy(false);
        }
      }}
    >
      <label>
        Password panitia
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
        />
      </label>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <button className="button primary" disabled={busy}>
        {busy ? "Memeriksa..." : "Login panitia"}
      </button>
    </form>
  );
}
