// Shared by the Next.js app and the standalone bot. Never guess between owners.
/** @param {{ user: { findMany: Function } }} db */
export async function ownerId(db) {
  const id = process.env.ADMIN_USER_ID?.trim()
  const users = await db.user.findMany({
    where: id ? { id } : {}, select: { id: true }, take: 2,
  })
  return users.length === 1 ? users[0].id : null
}
