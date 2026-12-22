import { db } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { UserEditor, UserListRow, type UserRow } from "@/components/UserEditor";

export default async function UsersPage() {
  const [users, restaurants] = await Promise.all([
    db.user.findMany({ include: { restaurants: true }, orderBy: [{ active: "desc" }, { name: "asc" }] }),
    db.restaurant.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const rows: UserRow[] = users.map((u) => ({
    id: u.id,
    username: u.username,
    name: u.name,
    role: u.role as UserRow["role"],
    active: u.active,
    restaurantIds: u.restaurants.map((r) => r.restaurantId),
  }));
  return (
    <>
      <PageHeader
        title="Users"
        subtitle={<>The main login (username <b>admin</b>, password from Railway) is always an owner. Add staff here with their own login.</>}
      />
      <div className="card mb-6">
        <h2 className="mb-3 h2">Add a user</h2>
        <UserEditor restaurants={restaurants} />
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="table table-stack">
          <thead>
            <tr>
              <th>Name</th>
              <th>Username</th>
              <th>Role</th>
              <th>Restaurants</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="text-stone-500">No users yet.</td>
              </tr>
            )}
            {rows.map((u) => (
              <UserListRow key={u.id} user={u} restaurants={restaurants} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
