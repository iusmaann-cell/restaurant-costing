import { PageHeader } from "@/components/PageHeader";
import { AccountForm } from "@/components/AccountForm";
import { ADMIN_UID, pageRole } from "@/lib/auth";

export default async function AccountPage() {
  const s = await pageRole("pricer");
  return (
    <>
      <PageHeader title="My account" subtitle={`Signed in as ${s.name}`} />
      {s.uid === ADMIN_UID ? (
        <p className="card max-w-md text-sm text-stone-700">
          You are using the main owner login. Its password is the <b>ADMIN_PASSWORD</b> variable in Railway, so change it there.
        </p>
      ) : (
        <AccountForm />
      )}
    </>
  );
}
