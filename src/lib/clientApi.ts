import { auth } from "./firebaseClient";

async function authHeader() {
  const user = auth.currentUser;
  if (!user) throw new Error("Not signed in");
  const idToken = await user.getIdToken(true);
  return { Authorization: `Bearer ${idToken}` };
}

export async function apiGet(path: string) {
  const headers = await authHeader();
  const res = await fetch(path, { headers, cache: "no-store" });
  return res.json();
}

export async function apiPost(path: string, body: any) {
  const headers = { ...(await authHeader()), "content-type": "application/json" };
  const res = await fetch(path, { method: "POST", headers, body: JSON.stringify(body) });
  return res.json();
}

export async function apiPut(path: string, body: any) {
  const headers = { ...(await authHeader()), "content-type": "application/json" };
  const res = await fetch(path, { method: "PUT", headers, body: JSON.stringify(body) });
  return res.json();
}

export async function apiDelete(path: string) {
  const headers = await authHeader();
  const res = await fetch(path, { method: "DELETE", headers });
  return res.json();
}
