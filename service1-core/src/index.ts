import "dotenv/config";
import express from "express";
import cors from "cors";
import exercisesRouter from "./routes/exercises";
import sessionsRouter from "./routes/sessions";
import authRouter from "./routes/auth";
import exportsRouter from "./routes/exports";
import routinesRouter from "./routes/routines";
import notificationsRouter from "./routes/notifications";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());

app.use("/api/exports", exportsRouter);
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "core-api" });
});

app.use("/api/auth", authRouter);
app.use("/api/exercises", exercisesRouter);
app.use("/api/sessions", sessionsRouter);
app.use("/api/routines", routinesRouter);
app.use("/api/notifications", notificationsRouter);

app.listen(PORT, () => {
  console.log(`Service 1 démarré sur le port ${PORT}`);
});