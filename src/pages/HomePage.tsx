import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { api, errorMessage, type DocumentSummary } from "../lib/api";
import { pendingWrites } from "../lib/pendingWrites";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export function HomePage({ account }: { account: ReactNode }) {
  const [documents, setDocuments] = useState<DocumentSummary[]>();
  const [busy, setBusy] = useState<"creating" | "uploading">();
  const [error, setError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const load = useCallback(async () => {
    await pendingWrites();
    try {
      setDocuments(await api.listDocuments());
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    document.title = "Ajaia Docs";
    void load();
    // Picks up documents shared while this tab was in the background.
    const refresh = () => void load();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [load]);

  async function create() {
    setBusy("creating");
    setError(undefined);
    try {
      const { id } = await api.createDocument();
      navigate(`/documents/${id}`);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(undefined);
    }
  }

  async function upload(file: File) {
    setError(undefined);
    if (file.size > MAX_UPLOAD_BYTES) {
      setError("That file is larger than the 5 MB limit.");
      return;
    }
    setBusy("uploading");
    try {
      const { id, notices } = await api.importFile(file);
      navigate(`/documents/${id}`, { state: { notices } });
    } catch (e) {
      setError(errorMessage(e));
      setBusy(undefined);
    }
  }

  async function remove(doc: DocumentSummary) {
    const others = doc.shareCount > 0 ? " Everyone it is shared with will lose access." : "";
    if (!window.confirm(`Delete “${doc.title}” permanently?${others}`)) return;
    setError(undefined);
    try {
      await api.deleteDocument(doc.id);
    } catch (e) {
      setError(errorMessage(e));
    }
    await load();
  }

  const owned = documents?.filter((d) => d.role === "owner");
  const shared = documents?.filter((d) => d.role !== "owner");

  return (
    <>
      <header className="topbar">
        <span className="brand">Ajaia Docs</span>
        {account}
      </header>
      <main className="home">
        <div className="actions">
          <button className="primary" disabled={!!busy} onClick={() => void create()}>New document</button>
          <button disabled={!!busy} onClick={() => fileInput.current?.click()}>
            {busy === "uploading" ? "Uploading…" : "Upload a file"}
          </button>
          <input
            ref={fileInput}
            type="file"
            hidden
            accept=".txt,.md,.docx"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // Lets the same file be chosen again.
              if (file) void upload(file);
            }}
          />
          <span className="muted">.txt, .md or .docx up to 5 MB. Opens as a new document.</span>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {!documents && !error && <p role="status">Loading your documents…</p>}

        {owned && (
          <section>
            <h2>Owned by you</h2>
            {owned.length === 0 ? (
              <p className="empty">You have no documents yet. Create one or upload a file to start.</p>
            ) : (
              <ul className="documents">
                {owned.map((doc) => (
                  <li key={doc.id}>
                    <Link to={`/documents/${doc.id}`}>{doc.title}</Link>
                    <span className="muted">
                      {doc.shareCount === 0
                        ? "Private"
                        : `Shared with ${doc.shareCount} ${doc.shareCount === 1 ? "person" : "people"}`}
                    </span>
                    <Edited at={doc.updatedAt} />
                    <button aria-label={`Delete ${doc.title}`} onClick={() => void remove(doc)}>Delete</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {shared && (
          <section>
            <h2>Shared with you</h2>
            {shared.length === 0 ? (
              <p className="empty">Documents other people share with you will appear here.</p>
            ) : (
              <ul className="documents">
                {shared.map((doc) => (
                  <li key={doc.id}>
                    <Link to={`/documents/${doc.id}`}>{doc.title}</Link>
                    <span className="muted">From {doc.owner.name}</span>
                    <Edited at={doc.updatedAt} />
                    <span className="badge">{doc.role === "editor" ? "Can edit" : "View only"}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </>
  );
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function Edited({ at }: { at: number }) {
  return (
    <time className="muted" dateTime={new Date(at).toISOString()}>
      {dateFormat.format(at)}
    </time>
  );
}
