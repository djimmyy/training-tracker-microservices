import { Router } from "express";
import { requireAuth } from "../middleware/auth";
import * as store from "../store/memoryStore";
import { createExport, listExports, getExportPath, ExportFormat } from "../exports/exportService";

const router = Router();
router.use(requireAuth);

// Lit ?format=..., "csv" par défaut. Renvoie null si la valeur est invalide.
function parseFormat(value: unknown): ExportFormat | null {
  if (value === undefined) return "csv";
  return value === "csv" || value === "json" ? value : null;
}

// POST /api/exports?format=csv|json
router.post("/", async (req, res) => {
  const format = parseFormat(req.query.format);
  if (!format) {
    res.status(400).json({ error: "Format invalide : utilise csv ou json" });
    return;
  }

  const sessions = await store.listSessions(req.userId!);
  if (sessions.length === 0) {
    res.status(400).json({ error: "Aucune séance à exporter" });
    return;
  }

  const info = await createExport(req.userId!, sessions, format);
  res.status(201).json(info);
});

// GET /api/exports
router.get("/", async (req, res) => {
  res.json(await listExports(req.userId!));
});

// GET /api/exports/:fileName  -> téléchargement
router.get("/:fileName", async (req, res) => {
  const filePath = await getExportPath(req.userId!, String(req.params.fileName));
  if (!filePath) {
    res.status(404).json({ error: "Export introuvable" });
    return;
  }
  res.download(filePath); // envoie le fichier avec l'en-tête "Content-Disposition: attachment"
});

export default router;