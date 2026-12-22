import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../config";

// On ajoute un champ "userId" au type Request d'Express
declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export function signToken(userId: string): string {
  return jwt.sign({}, JWT_SECRET, { subject: userId, expiresIn: "7d" });
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Token manquant" });
    return;
  }

  const token = header.slice("Bearer ".length);

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (typeof payload === "string" || !payload.sub) throw new Error("payload invalide");
    req.userId = payload.sub; // l'id de l'utilisateur, mis dans le token à la connexion
    next();                   // on laisse passer vers la route
  } catch {
    res.status(401).json({ error: "Token invalide ou expiré" });
  }
}