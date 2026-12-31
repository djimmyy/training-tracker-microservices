import { prisma } from "../db/prisma";
import { PublicUser, User } from "../types";

function toUser(row: { id: string; email: string; passwordHash: string; createdAt: Date }): User {
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.passwordHash,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function findUserByEmail(email: string): Promise<User | undefined> {
  const row = await prisma.user.findUnique({ where: { email } });
  return row ? toUser(row) : undefined;
}

export async function findUserById(id: string): Promise<User | undefined> {
  const row = await prisma.user.findUnique({ where: { id } });
  return row ? toUser(row) : undefined;
}

export async function createUser(email: string, passwordHash: string): Promise<User> {
  const row = await prisma.user.create({ data: { email, passwordHash } });
  return toUser(row);
}

export function toPublicUser({ passwordHash, ...rest }: User): PublicUser {
  return rest;
}