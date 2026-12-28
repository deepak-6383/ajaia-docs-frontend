import type { User } from "../lib/api";

export function AccountMenu({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  return (
    <div className="account">
      <span className="account-name" title={user.email}>{user.name}</span>
      <button onClick={onSignOut}>Switch account</button>
    </div>
  );
}
