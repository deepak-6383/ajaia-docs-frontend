export interface User {
  id: string;
  name: string;
  email: string;
}

export type ShareRole = "viewer" | "editor";
export type Role = "owner" | ShareRole;

export interface DocumentSummary {
  id: string;
  title: string;
  updatedAt: number;
  owner: { name: string; email: string };
  role: Role;
  shareCount: number;
}

export interface DocumentDetail extends Omit<DocumentSummary, "shareCount"> {
  content: string;
  version: number;
}

export interface Share extends User {
  role: ShareRole;
}

export class ApiError extends Error {
  constructor(
    /** 0 means the server could not be reached. */
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body !== undefined && !isForm ? { "Content-Type": "application/json" } : undefined,
      body: isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Could not reach the server. Check your connection.");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(res.status, data?.error ?? "The server is not responding properly. Please try again.");
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

const doc = (id: string) => `/documents/${encodeURIComponent(id)}`;

export const api = {
  users: () => request<{ users: User[] }>("GET", "/users").then((r) => r.users),
  session: () => request<{ user: User | null }>("GET", "/session").then((r) => r.user),
  signIn: (userId: string) => request<{ user: User }>("POST", "/session", { userId }).then((r) => r.user),
  signOut: () => request<void>("DELETE", "/session"),

  listDocuments: () => request<{ documents: DocumentSummary[] }>("GET", "/documents").then((r) => r.documents),
  createDocument: (body: { title?: string; content?: string } = {}) =>
    request<{ id: string }>("POST", "/documents", body),
  importFile: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{ id: string; notices: string[] }>("POST", "/documents/import", form);
  },
  getDocument: (id: string) => request<{ document: DocumentDetail }>("GET", doc(id)).then((r) => r.document),
  rename: (id: string, title: string) => request<{ title: string }>("PUT", `${doc(id)}/title`, { title }),
  saveContent: (id: string, content: string, version: number) =>
    request<{ version: number }>("PUT", `${doc(id)}/content`, { content, version }),
  deleteDocument: (id: string) => request<void>("DELETE", doc(id)),

  listShares: (id: string) => request<{ shares: Share[] }>("GET", `${doc(id)}/shares`).then((r) => r.shares),
  share: (id: string, email: string, role: ShareRole) =>
    request<{ shares: Share[] }>("PUT", `${doc(id)}/shares`, { email, role }).then((r) => r.shares),
  unshare: (id: string, userId: string) =>
    request<{ shares: Share[] }>("DELETE", `${doc(id)}/shares/${encodeURIComponent(userId)}`).then((r) => r.shares),
};

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}
