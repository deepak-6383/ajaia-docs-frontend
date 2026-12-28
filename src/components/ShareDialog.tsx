import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, errorMessage, type Share, type ShareRole, type User } from "../lib/api";

interface Props {
  documentId: string;
  owner: { name: string; email: string };
  onClose: () => void;
}

export function ShareDialog({ documentId, owner, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [shares, setShares] = useState<Share[]>();
  const [people, setPeople] = useState<User[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ShareRole>("editor");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    dialog.current?.showModal();
    Promise.all([api.listShares(documentId), api.users()]).then(
      ([loadedShares, users]) => {
        setShares(loadedShares);
        setPeople(users);
      },
      (e) => setError(errorMessage(e)),
    );
  }, [documentId]);

  async function update(action: () => Promise<Share[]>): Promise<boolean> {
    setBusy(true);
    setError(undefined);
    try {
      setShares(await action());
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await update(() => api.share(documentId, email, role))) setEmail("");
  }

  const suggestions = people.filter(
    (p) => p.email !== owner.email && !shares?.some((s) => s.id === p.id),
  );

  return (
    <dialog ref={dialog} className="dialog" onClose={onClose} aria-labelledby="share-title">
      <header>
        <h2 id="share-title">Share document</h2>
        <button aria-label="Close" onClick={() => dialog.current?.close()}>✕</button>
      </header>

      <form className="share-form" onSubmit={submit}>
        <label>
          Email
          <input
            type="email"
            required
            autoFocus
            autoComplete="off"
            placeholder="bob@example.com"
            list="people"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <datalist id="people">
          {suggestions.map((p) => <option key={p.id} value={p.email}>{p.name}</option>)}
        </datalist>
        <label>
          Access
          <RoleSelect value={role} onChange={setRole} />
        </label>
        <button className="primary" disabled={busy}>Share</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}

      <h3>People with access</h3>
      <ul className="people">
        <li>
          <Person {...owner} />
          <span className="muted">Owner</span>
        </li>
        {shares?.map((share) => (
          <li key={share.id}>
            <Person {...share} />
            <RoleSelect
              label={`Access for ${share.name}`}
              value={share.role}
              disabled={busy}
              onChange={(next) => void update(() => api.share(documentId, share.email, next))}
            />
            <button
              disabled={busy}
              aria-label={`Remove ${share.name}`}
              onClick={() => void update(() => api.unshare(documentId, share.id))}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </dialog>
  );
}

function Person({ name, email }: { name: string; email: string }) {
  return (
    <div className="person">
      <strong>{name}</strong>
      <span className="muted">{email}</span>
    </div>
  );
}

function RoleSelect(props: {
  value: ShareRole;
  onChange: (role: ShareRole) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <select
      aria-label={props.label}
      value={props.value}
      disabled={props.disabled}
      onChange={(e) => props.onChange(e.target.value as ShareRole)}
    >
      <option value="editor">Can edit</option>
      <option value="viewer">Can view</option>
    </select>
  );
}
