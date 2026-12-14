import express from "express";
import cors from "cors";
import exercisesRouter from "./routes/exercises";
import sessionsRouter from "./routes/sessions";
import authRouter from "./routes/auth";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// 1. Middlewares globaux : TOUJOURS avant les routes
app.use(cors());
app.use(express.json());

// 2. Routes
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "core-api" });
});

app.use("/api/auth", authRouter);
app.use("/api/exercises", exercisesRouter);
app.use("/api/sessions", sessionsRouter);

// 3. Démarrage
app.listen(PORT, () => {
  console.log(`Service 1 démarré sur le port ${PORT}`);
});