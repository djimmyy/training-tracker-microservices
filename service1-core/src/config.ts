const isProduction = process.env.NODE_ENV === "production";

if (isProduction && !process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET doit être défini en production");
}

export const JWT_SECRET = process.env.JWT_SECRET ?? "dev-secret-a-ne-pas-utiliser-en-prod";