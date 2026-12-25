// Everything the admin area saves lives in this browser's localStorage: there is no server.
// The `api` object keeps one place for all reads and writes so screens never touch storage directly.

/** Placeholder swapped for the saved photo's name when a settings save carries a photo. */
export const UPLOAD_TOKEN = "__UPLOAD__.png";
/** Fired on window whenever the admin signs in or out. */
export const AUTH_EVENT = "shalom-auth-change";

const KEYS = {
  admins: "shalom-admins", session: "shalom-admin-session", leaders: "shalom-leaders", gallery: "shalom-gallery",
  inquiries: "shalom-inquiries", volunteers: "shalom-volunteers", settings: "shalom-settings", upload: "shalom-upload:",
} as const;

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); this.name = "ApiError"; }
}
export const apiMessage = (error: unknown, fallback = "Something went wrong. Please try again.") =>
  error instanceof ApiError ? error.message : fallback;

const store = (): Storage | null => {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
};
function read<T>(key: string, fallback: T): T {
  try { const raw = store()?.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; }
}
function writeRaw(key: string, value: string) {
  const s = store();
  if (!s) throw new ApiError("This browser does not allow saving. Turn off private mode and try again.", 500);
  try { s.setItem(key, value); }
  catch { throw new ApiError("This browser's storage is full. Delete some photos and try again.", 507); }
}
const write = (key: string, value: unknown) => writeRaw(key, JSON.stringify(value));
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
const now = () => new Date().toISOString();

/** Address of a saved photo; empty when there is none so callers show their fallback image. */
export function uploadUrl(path: string | null | undefined): string {
  if (!path) return "";
  try { return store()?.getItem(KEYS.upload + path) ?? ""; } catch { return ""; }
}

/** Shrinks a photo so it fits in browser storage, and returns it as a data URL. */
async function fileToDataUrl(file: File): Promise<string> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } catch {
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new ApiError("Could not read that photo.", 400));
      reader.readAsDataURL(file);
    });
  }
}
async function saveUpload(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new ApiError("Choose an image file.", 400);
  const name = `${newId()}.jpg`;
  writeRaw(KEYS.upload + name, await fileToDataUrl(file));
  return name;
}
function removeUploads(names: string[]) {
  for (const name of names) { try { store()?.removeItem(KEYS.upload + name); } catch { /* nothing to remove */ } }
}

export type Admin = { id: string; email: string };
export type Leader = { id: string; name: string; role: string; sort: number; created_at: string };
export type GalleryItem = { id: string; title: string; category: string; image_path: string; created_at: string };
export type InquiryRow = { id: string; name: string; phone: string; email: string | null; type: string; message: string; created_at: string };
export type VolunteerRow = { id: string; full_name: string; phone: string; email: string; city: string; interest: string; created_at: string };
type LeaderInput = Pick<Leader, "name" | "role" | "sort">;
type StoredAdmin = Admin & { hash: string };

export const DEFAULT_ANNOUNCEMENT =
  "Volunteers welcome — join our weekend education & meal programs. Call +91 87542 03832.";
/** The board shown until an admin edits it. */
export const DEFAULT_LEADERS: Leader[] = ([
  ["JOHN MARK.C", "Director", 1], ["ANANDAKUMAR.Y", "Secretary", 2], ["SELVARANI.J", "Treasurer", 3],
  ["JAMES DURAIRAJ.M", "Trustee", 10], ["JEYAKRISHNAN.M", "Trustee", 11], ["PETER PAUL", "Trustee", 12], ["DEKSHINA MOORTHY.P", "Trustee", 13],
] as const).map(([name, role, sort]) => ({ id: `default-${sort}`, name, role, sort, created_at: "" }));

// ---- admin accounts -------------------------------------------------------------------------
const normalEmail = (email: string) => email.trim().toLowerCase();
async function hashPassword(email: string, password: string): Promise<string> {
  const bytes = new TextEncoder().encode(`shalom-admin:${email}:${password}`);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
/** Admin accounts created on the Sign Up tab; only a scrambled copy of each password is kept. */
function readAdmins(): StoredAdmin[] {
  const saved = read<StoredAdmin[]>(KEYS.admins, []);
  return Array.isArray(saved) ? saved : [];
}
function currentAdmin(): Admin | null {
  let email: string | null = null;
  try { email = store()?.getItem(KEYS.session) ?? null; } catch { email = null; }
  const found = email ? readAdmins().find((a) => a.email === email) : undefined;
  return found ? { id: found.id, email: found.email } : null;
}
function setSession(email: string | null) {
  if (email) writeRaw(KEYS.session, email);
  else { try { store()?.removeItem(KEYS.session); } catch { /* already signed out */ } }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(AUTH_EVENT));
}
function requireAdmin() {
  if (!currentAdmin()) throw new ApiError("Please sign in again.", 401);
}

/** Public pages: use built-in content instead of failing when storage cannot be read. */
export async function orFallback<T>(load: () => Promise<T>, fallback: T): Promise<T> {
  try { return await load(); } catch { return fallback; }
}

const bySort = (a: Leader, b: Leader) => a.sort - b.sort || a.name.localeCompare(b.name);
const readLeaders = () => [...read<Leader[]>(KEYS.leaders, DEFAULT_LEADERS)].sort(bySort);
const newestFirst = <T extends { created_at: string }>(rows: T[]) => [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at));
function removeRow<T extends { id: string }>(key: string, id: string): T | undefined {
  const rows = read<T[]>(key, []);
  write(key, rows.filter((row) => row.id !== id));
  return rows.find((row) => row.id === id);
}

export const api = {
  auth: {
    async login(email: string, password: string): Promise<Admin> {
      const address = normalEmail(email);
      const found = readAdmins().find((a) => a.email === address);
      if (!found || found.hash !== (await hashPassword(address, password))) throw new ApiError("Wrong email or password.", 401);
      setSession(address);
      return { id: found.id, email: found.email };
    },
    async signup(email: string, password: string): Promise<Admin> {
      const address = normalEmail(email);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw new ApiError("Enter a valid email address.", 400);
      if (password.length < 8) throw new ApiError("Choose a password of at least 8 characters.", 400);
      const admins = readAdmins();
      if (admins.some((a) => a.email === address)) throw new ApiError("That email already has an account. Sign in instead.", 409);
      const admin = { id: newId(), email: address };
      // Creating an account does not sign in: the admin signs in next with the same details.
      write(KEYS.admins, [...admins, { ...admin, hash: await hashPassword(address, password) }]);
      return admin;
    },
    async me(): Promise<Admin> {
      const admin = currentAdmin();
      if (!admin) throw new ApiError("Please sign in again.", 401);
      return admin;
    },
    signOut() { setSession(null); },
  },
  leaders: {
    list: async () => readLeaders(),
    async create(row: LeaderInput): Promise<Leader> {
      requireAdmin();
      const leader = { ...row, id: newId(), created_at: now() };
      write(KEYS.leaders, [...readLeaders(), leader]);
      return leader;
    },
    async update(id: string, row: LeaderInput): Promise<Leader> {
      requireAdmin();
      const leaders = readLeaders();
      const existing = leaders.find((l) => l.id === id);
      if (!existing) throw new ApiError("That member no longer exists.", 404);
      const updated = { ...existing, ...row };
      write(KEYS.leaders, leaders.map((l) => (l.id === id ? updated : l)));
      return updated;
    },
    async remove(id: string): Promise<void> {
      requireAdmin();
      write(KEYS.leaders, readLeaders().filter((l) => l.id !== id));
    },
  },
  gallery: {
    list: async () => newestFirst(read<GalleryItem[]>(KEYS.gallery, [])),
    async create(form: FormData): Promise<GalleryItem> {
      requireAdmin();
      const file = form.get("file");
      const title = String(form.get("title") ?? "").trim();
      if (!(file instanceof File) || !file.size || !title) throw new ApiError("Add a title and choose a photo.", 400);
      const image_path = await saveUpload(file);
      const item = { id: newId(), title, category: String(form.get("category") ?? "Events"), image_path, created_at: now() };
      try { write(KEYS.gallery, [...read<GalleryItem[]>(KEYS.gallery, []), item]); }
      catch (error) { removeUploads([image_path]); throw error; }
      return item;
    },
    async remove(id: string): Promise<void> {
      requireAdmin();
      const removed = removeRow<GalleryItem>(KEYS.gallery, id);
      if (removed) removeUploads([removed.image_path]);
    },
  },
  inquiries: {
    async list(): Promise<InquiryRow[]> { requireAdmin(); return newestFirst(read<InquiryRow[]>(KEYS.inquiries, [])); },
    async create(row: Omit<InquiryRow, "id" | "created_at">): Promise<{ id: string }> {
      const id = newId();
      write(KEYS.inquiries, [...read<InquiryRow[]>(KEYS.inquiries, []), { ...row, id, created_at: now() }]);
      return { id };
    },
    async remove(id: string): Promise<void> { requireAdmin(); removeRow<InquiryRow>(KEYS.inquiries, id); },
  },
  volunteers: {
    async list(): Promise<VolunteerRow[]> { requireAdmin(); return newestFirst(read<VolunteerRow[]>(KEYS.volunteers, [])); },
    async create(row: Omit<VolunteerRow, "id" | "created_at">): Promise<{ id: string }> {
      const id = newId();
      write(KEYS.volunteers, [...read<VolunteerRow[]>(KEYS.volunteers, []), { ...row, id, created_at: now() }]);
      return { id };
    },
    async remove(id: string): Promise<void> { requireAdmin(); removeRow<VolunteerRow>(KEYS.volunteers, id); },
  },
  settings: {
    /** Every setting as key → stored text (JSON documents are still strings here). */
    get: async () => read<Record<string, string>>(KEYS.settings, {}),
    /** Saves one setting; `file` replaces UPLOAD_TOKEN inside value, `remove` deletes old photos after the save. */
    async put(key: string, value: string, extra: { file?: File | null; remove?: string[] } = {}) {
      requireAdmin();
      const file = extra.file ? await saveUpload(extra.file) : null;
      const stored = file ? value.split(UPLOAD_TOKEN).join(file) : value;
      try { write(KEYS.settings, { ...read<Record<string, string>>(KEYS.settings, {}), [key]: stored }); }
      catch (error) { if (file) removeUploads([file]); throw error; }
      removeUploads(extra.remove ?? []);
      return { key, value: stored, file };
    },
  },
};
