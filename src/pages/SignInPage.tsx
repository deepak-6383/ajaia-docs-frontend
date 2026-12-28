import { useEffect, useState } from "react";
import { api, errorMessage, type User } from "../lib/api";

export function SignInPage({ onSignedIn }: { onSignedIn: (user: User) => void }) {
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState<string>();

  useEffect(() => {
    api.users().then(setUsers, (e) => setError(errorMessage(e)));
  }, []);

  async function signIn(id: string) {
    setError(undefined);
    try {
      onSignedIn(await api.signIn(id));
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <main className="sign-in">
      <h1>Ajaia Docs</h1>
      <p>Choose a demo account. No password is needed.</p>
      <ul>
        {users.map((user) => (
          <li key={user.id}>
            <button onClick={() => void signIn(user.id)}>
              <strong>{user.name}</strong>
              <span className="muted">{user.email}</span>
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="muted">
        To see sharing from both sides at once, open a second account in a private window.
      </p>
    </main>
  );
}
