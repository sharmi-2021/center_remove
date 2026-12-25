import { beforeEach, describe, expect, it } from "vitest";
import { api, DEFAULT_LEADERS, uploadUrl } from "./api";

beforeEach(() => window.localStorage.clear());

const EMAIL = "owner@example.org";
const PASSWORD = "good-password";
const signIn = async () => { await api.auth.signup(EMAIL, PASSWORD); await api.auth.login(EMAIL, PASSWORD); };

describe("browser-only admin sign-in", () => {
  it("has no account until one is created on Sign Up", async () => {
    await expect(api.auth.me()).rejects.toMatchObject({ status: 401 });
    await expect(api.auth.login(EMAIL, PASSWORD)).rejects.toThrow("Wrong email or password.");
    await expect(api.auth.login("admin@shalomlifecenter.org", "shalomlife25@")).rejects.toMatchObject({ status: 401 });
  });
  it("signs in only with the exact details that were created", async () => {
    await api.auth.signup("Owner@Example.org", PASSWORD);
    await expect(api.auth.me()).rejects.toMatchObject({ status: 401 });
    await expect(api.auth.login(EMAIL, "good-passworD")).rejects.toMatchObject({ status: 401 });
    await expect(api.auth.login("other@example.org", PASSWORD)).rejects.toMatchObject({ status: 401 });
    expect((await api.auth.login(EMAIL, PASSWORD)).email).toBe(EMAIL);
    expect((await api.auth.me()).email).toBe(EMAIL);
    api.auth.signOut();
    await expect(api.auth.me()).rejects.toMatchObject({ status: 401 });
  });
  it("refuses a second account for the same email, a bad email and a short password", async () => {
    await api.auth.signup(EMAIL, PASSWORD);
    await expect(api.auth.signup(EMAIL, "another-password")).rejects.toMatchObject({ status: 409 });
    await expect(api.auth.signup("not-an-email", PASSWORD)).rejects.toMatchObject({ status: 400 });
    await expect(api.auth.signup("short@example.org", "short")).rejects.toMatchObject({ status: 400 });
  });
  it("never keeps a readable password in storage", async () => {
    await api.auth.signup(EMAIL, PASSWORD);
    expect(JSON.stringify({ ...window.localStorage })).not.toContain(PASSWORD);
  });
});

describe("browser-only admin data", () => {
  it("needs a signed-in admin to change or read private content", async () => {
    await expect(api.leaders.create({ name: "X", role: "Trustee", sort: 1 })).rejects.toMatchObject({ status: 401 });
    await expect(api.settings.put("announcement", "Hello")).rejects.toMatchObject({ status: 401 });
    await expect(api.inquiries.list()).rejects.toMatchObject({ status: 401 });
  });
  it("shows the built-in board until an admin edits it, then keeps the edits", async () => {
    expect(await api.leaders.list()).toEqual(DEFAULT_LEADERS);
    await signIn();
    const added = await api.leaders.create({ name: "NEW MEMBER", role: "Trustee", sort: 2 });
    await api.leaders.remove("default-1");
    const names = (await api.leaders.list()).map((l) => l.name);
    expect(names).toHaveLength(DEFAULT_LEADERS.length);
    expect(names).toContain("NEW MEMBER");
    expect(names).not.toContain("JOHN MARK.C");
    await api.leaders.update(added.id, { name: "RENAMED", role: "Secretary", sort: 0 });
    expect((await api.leaders.list())[0]).toMatchObject({ name: "RENAMED", role: "Secretary" });
  });
  it("saves visitor forms without sign-in and lists them for the admin", async () => {
    await api.inquiries.create({ name: "Asha", phone: "9999999999", email: null, type: "Volunteer", message: "Hi" });
    await api.volunteers.create({ full_name: "Ravi", phone: "9999999999", email: "r@x.in", city: "Sivakasi", interest: "Teaching" });
    await signIn();
    const inquiries = await api.inquiries.list();
    expect(inquiries.map((q) => q.name)).toEqual(["Asha"]);
    expect((await api.volunteers.list()).map((v) => v.full_name)).toEqual(["Ravi"]);
    await api.inquiries.remove(inquiries[0]!.id);
    expect(await api.inquiries.list()).toEqual([]);
  });
  it("saves a photo with its setting and removes replaced photos", async () => {
    await signIn();
    const file = new File(["img"], "qr.png", { type: "image/png" });
    const first = await api.settings.put("donation", JSON.stringify({ qrPath: "__UPLOAD__.png" }), { file });
    expect(first.file).toMatch(/^[a-z0-9]+\.jpg$/);
    expect(JSON.parse((await api.settings.get())["donation"]!)).toEqual({ qrPath: first.file });
    expect(uploadUrl(first.file)).toMatch(/^data:/);
    await api.settings.put("donation", JSON.stringify({ qrPath: null }), { remove: [first.file!] });
    expect(uploadUrl(first.file)).toBe("");
    expect(uploadUrl(null)).toBe("");
  });
});
