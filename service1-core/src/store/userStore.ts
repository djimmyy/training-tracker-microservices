import { randomUUID } from "crypto";
import { PublicUser, User } from "../types";

const users: User[] = [];

export function findUserByEmail(email: string): User | undefined {
  return users.find((u) => u.email === email);
}

export function findUserById(id: string): User | undefined {
  return users.find((u) => u.id === id);
}

export function createUser(email: string, passwordHash: string): User {
  const user: User = { id: randomUUID(), email, passwordHash, createdAt: new Date().toISOString() };
  users.push(user);
  return user;
}

// Retire le hash avant d'envoyer l'utilisateur au client
export function toPublicUser({ passwordHash, ...rest }: User): PublicUser {
  return rest;
}