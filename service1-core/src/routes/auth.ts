import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { requireAuth, signToken } from "../middleware/auth";
import * as users from "../store/userStore";

const router = Router();

const credentialsSchema = z.object({
  email: z.email("Email invalide"),
  password: z.string().min(8, "8 caractères minimum").max(100),
});

// POST /api/auth/register
router.post("/register", async (req, res) => {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Données invalides", details: parsed.error.issues });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  if (await users.findUserByEmail(email)) {
    res.status(409).json({ error: "Cet email est déjà utilisé" });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const user = await users.createUser(email, passwordHash);

  res.status(201).json({ token: signToken(user.id), user: users.toPublicUser(user) });
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Données invalides", details: parsed.error.issues });
    return;
  }

  const user = await users.findUserByEmail(parsed.data.email.toLowerCase());
  const valid = user && (await bcrypt.compare(parsed.data.password, user.passwordHash));

  if (!user || !valid) {
    // Message volontairement vague : on ne dit pas si c'est l'email ou le mot de passe
    res.status(401).json({ error: "Email ou mot de passe incorrect" });
    return;
  }

  res.json({ token: signToken(user.id), user: users.toPublicUser(user) });
});

// GET /api/auth/me : qui suis-je ?
router.get("/me", requireAuth, async (req, res) => {
  const user = await users.findUserById(req.userId!);
  if (!user) {
    res.status(404).json({ error: "Utilisateur introuvable" });
    return;
  }
  res.json(users.toPublicUser(user));
});

export default router;