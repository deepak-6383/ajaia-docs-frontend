import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ShareDialog } from "../components/ShareDialog";
import { Toolbar } from "../components/Toolbar";
import { api, errorMessage, type DocumentDetail } from "../lib/api";
import { Autosaver, type SaveStatus } from "../lib/autosave";
import { pendingWrites, trackWrite } from "../lib/pendingWrites";

interface PageProps {
  id: string;
  account: ReactNode;
}

export function EditorPage({ id, account }: PageProps) {
  const [document, setDocument] = useState<DocumentDetail>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let current = true;
    pendingWrites()
      .then(() => api.getDocument(id))
      .then(
        (loaded) => current && setDocument(loaded),
        (e) => current && setError(errorMessage(e)),
      );
    return () => {
      current = false;
    };
  }, [id]);

  if (error) {
    return (
      <main className="message">
        <h1>Can’t open this document</h1>
        <p>{error}</p>
        <Link to="/">Go to your documents</Link>
      </main>
    );
  }
  if (!document) return <p className="message" role="status">Opening document…</p>;
  return <DocumentEditor initial={document} account={account} />;
}

function DocumentEditor({ initial, account }: { initial: DocumentDetail; account: ReactNode }) {
  const { id, owner } = initial;
  const [role, setRole] = useState(initial.role);
  const [title, setTitle] = useState(initial.title);
  const [savedTitle, setSavedTitle] = useState(initial.title);
  const [status, setStatus] = useState<SaveStatus>({ state: "saved" });
  const [error, setError] = useState<string>();
  const [sharing, setSharing] = useState(false);
  const location = useLocation();
  const [notices, setNotices] = useState<string[]>(location.state?.notices ?? []);
  const navigate = useNavigate();
  const saver = useRef<Autosaver>(null);
  const canEdit = role !== "viewer";

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: !canEdit } }),
      Placeholder.configure({ placeholder: "Start writing…" }),
    ],
    content: initial.content,
    editable: canEdit,
    editorProps: { attributes: { "aria-label": "Document content", class: "page" } },
    onUpdate: ({ editor }) => saver.current?.change(editor.getHTML()),
  });

  useEffect(() => {
    const autosaver = new Autosaver({
      version: initial.version,
      save: (content, version) => api.saveContent(id, content, version),
      onStatus: setStatus,
    });
    saver.current = autosaver;
    const warn = (event: BeforeUnloadEvent) => {
      if (autosaver.hasUnsavedChanges) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      trackWrite(autosaver.dispose());
    };
  }, [id, initial.version]);

  useEffect(() => {
    window.document.title = `${savedTitle} – Ajaia Docs`;
  }, [savedTitle]);

  // An import notice belongs to the first visit only, not to later reloads.
  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);

  function show(latest: DocumentDetail) {
    editor.commands.setContent(latest.content, { emitUpdate: false });
    editor.setEditable(latest.role !== "viewer", false);
    setRole(latest.role);
    setTitle(latest.title);
    setSavedTitle(latest.title);
    saver.current?.reset(latest.version);
  }

  // Returning to the tab picks up other people's changes, unless there are local ones to protect.
  useEffect(() => {
    async function refresh() {
      if (saver.current?.hasUnsavedChanges) return;
      const latest = await api.getDocument(id).catch(() => null);
      const current = saver.current;
      if (!latest || !current || current.hasUnsavedChanges) return;
      if (latest.version > current.currentVersion || latest.role !== role) show(latest);
    }
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  });

  async function loadLatest() {
    setError(undefined);
    try {
      show(await api.getDocument(id));
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function saveAsCopy() {
    setError(undefined);
    try {
      const copy = await api.createDocument({
        title: `${savedTitle.slice(0, 190)} (my copy)`,
        content: editor.getHTML(),
      });
      saver.current?.reset(saver.current.currentVersion); // The text is safe in the copy.
      navigate(`/documents/${copy.id}`);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  function saveTitle() {
    const next = title.trim() || "Untitled document";
    setTitle(next);
    if (next === savedTitle) return;
    setError(undefined);
    trackWrite(
      api.rename(id, next).then(
        () => setSavedTitle(next),
        (e) => {
          setTitle(savedTitle);
          setError(`The title was not changed. ${errorMessage(e)}`);
        },
      ),
    );
  }

  return (
    <div className="editor-screen">
      <header className="topbar">
        <Link to="/" className="back">← Documents</Link>
        <input
          className="title-input"
          aria-label="Document title"
          value={title}
          maxLength={200}
          readOnly={!canEdit}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={saveTitle}
          onKeyDown={(e) => {
            if (e.key === "Enter") editor.commands.focus();
          }}
        />
        {canEdit && <StatusLabel status={status} />}
        {role === "owner" ? (
          <button className="primary" onClick={() => setSharing(true)}>Share</button>
        ) : (
          <span className="badge">
            {role === "editor" ? "Can edit" : "View only"} · from {owner.name}
          </span>
        )}
        {account}
      </header>
      {canEdit && <Toolbar editor={editor} />}

      {status.state === "conflict" && (
        <div className="banner" role="alert">
          <p>
            Someone else changed this document while you were editing, so your latest changes are not saved.
          </p>
          <button className="primary" onClick={() => void saveAsCopy()}>Save mine as a copy</button>
          <button onClick={() => void loadLatest()}>Discard mine and load theirs</button>
        </div>
      )}
      {status.state === "blocked" && (
        <div className="banner" role="alert">
          <p>Your latest changes are not saved. {status.message}</p>
          <button onClick={() => void saveAsCopy()}>Save mine as a copy</button>
        </div>
      )}
      {error && <p className="banner error" role="alert">{error}</p>}
      {notices.length > 0 && (
        <div className="banner info" role="status">
          <p>{notices.join(" ")}</p>
          <button onClick={() => setNotices([])}>Dismiss</button>
        </div>
      )}

      <main className="canvas">
        <EditorContent editor={editor} />
      </main>
      {sharing && <ShareDialog documentId={id} owner={owner} onClose={() => setSharing(false)} />}
    </div>
  );
}

const STATUS_TEXT: Record<SaveStatus["state"], string> = {
  saved: "Saved",
  unsaved: "Unsaved changes",
  saving: "Saving…",
  retrying: "Not saved. Retrying…",
  conflict: "Not saved",
  blocked: "Not saved",
};

function StatusLabel({ status }: { status: SaveStatus }) {
  return (
    <span className="status" role="status" title={"message" in status ? status.message : undefined}>
      {STATUS_TEXT[status.state]}
    </span>
  );
}
