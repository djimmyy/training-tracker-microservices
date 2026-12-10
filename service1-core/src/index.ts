import express from "express";
import cors from "cors";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Middlewares : ils s'exécutent sur chaque requête, avant les routes
app.use(cors());          // autorise les appels depuis le front
app.use(express.json());  // transforme le corps JSON des requêtes en objet (req.body)

// Route de santé : utilisée pour vérifier que le service tourne (et par Kubernetes plus tard)
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "core-api" });
});

app.listen(PORT, () => {
  console.log(`Service 1 démarré sur le port ${PORT}`);
});