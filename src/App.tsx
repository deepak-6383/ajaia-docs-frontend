import { useCallback, useEffect, useState } from "react";
import { Link, Route, Routes, useNavigate, useParams } from "react-router";
import { AccountMenu } from "./components/AccountMenu";
import { api, errorMessage, type User } from "./lib/api";
import { pendingWrites } from "./lib/pendingWrites";
import { EditorPage } from "./pages/EditorPage";
import { HomePage } from "./pages/HomePage";
import { SignInPage } from "./pages/SignInPage";

export function App() {
  const [user, setUser] = useState<User | null>();
  const [error, setError] = useState<string>();
  const navigate = useNavigate();

  const loadSession = useCallback(() => {
    setError(undefined);
    api.session().then(setUser, (e) => setError(errorMessage(e)));
  }, []);
  useEffect(loadSession, [loadSession]);

  async function signOut() {
    navigate("/");
    setUser(null); // Unmounts the editor, which starts its final save.
    await new Promise((resolve) => setTimeout(resolve));
    await pendingWrites(); // That save still needs the session.
    await api.signOut().catch(() => {});
  }

  if (error) {
    return (
      <main className="message">
        <h1>Ajaia Docs is not responding</h1>
        <p>{error}</p>
        <button className="primary" onClick={loadSession}>Try again</button>
      </main>
    );
  }
  if (user === undefined) return <p className="message" role="status">Loading…</p>;
  if (user === null) return <SignInPage onSignedIn={setUser} />;

  const account = <AccountMenu user={user} onSignOut={signOut} />;
  return (
    <Routes>
      <Route path="/" element={<HomePage account={account} />} />
      <Route path="/documents/:id" element={<EditorRoute account={account} />} />
      <Route
        path="*"
        element={
          <main className="message">
            <h1>Page not found</h1>
            <Link to="/">Go to your documents</Link>
          </main>
        }
      />
    </Routes>
  );
}

/** Keyed by id so that each document gets a fresh editor and autosaver. */
function EditorRoute({ account }: { account: React.ReactNode }) {
  const { id } = useParams();
  return <EditorPage key={id} id={id!} account={account} />;
}
