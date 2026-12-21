import { pageRole } from "@/lib/auth";

export default async function OwnerOnly({ children }: { children: React.ReactNode }) {
  await pageRole("owner");
  return children;
}
