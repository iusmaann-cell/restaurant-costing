import { logout } from "@/actions/auth";

export function SignOut({ className }: { className?: string }) {
  return (
    <form action={logout}>
      <button className={className}>Sign out</button>
    </form>
  );
}
