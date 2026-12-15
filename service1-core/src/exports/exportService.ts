import fs from "fs/promises";
import path from "path";
import { Session } from "../types";

// Dossier des exports : local en dev, volume persistant (PVC) dans Kubernetes
export const EXPORT_DIR = process.env.EXPORT_DIR ?? path.join(process.cwd(), "exports");

export type ExportFormat = "csv" | "json";

export interface ExportFileInfo {
  fileName: string;
  format: ExportFormat;
  sizeBytes: number;
  createdAt: string;
}

// Seuls les noms de fichiers générés par nous sont acceptés (sécurité)
const FILE_NAME_REGEX = /^seances-[0-9TZ-]+\.(csv|json)$/;

function userDir(userId: string): string {
  return path.join(EXPORT_DIR, userId);
}

// ---------- Formatage CSV ----------

// Prépare une valeur pour une cellule CSV
function csvCell(value: string | number | undefined): string {
  if (value === undefined) return "";
  let text = String(value);

  // Anti "injection de formule" : Excel exécute les cellules commençant par = + - @
  if (typeof value === "string" && /^[=+\-@]/.test(text)) text = "'" + text;

  // Si la valeur contient une virgule, un guillemet ou un retour à la ligne : on l'entoure de guillemets
  if (/[",\n\r]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;

  return text;
}

// Une ligne par SÉRIE (format "à plat", facile à ouvrir dans Excel)
export function sessionsToCsv(sessions: Session[]): string {
  const header = ["date", "exercise_id", "exercise_name", "set_number", "weight_kg", "reps", "rpe", "notes"];
  const rows = [header.join(",")];

  for (const session of sessions) {
    for (const exercise of session.exercises) {
      exercise.sets.forEach((set, index) => {
        rows.push(
          [
            session.date,
            exercise.exerciseId,
            exercise.exerciseName,
            index + 1,
            set.weightKg,
            set.reps,
            set.rpe,
            session.notes,
          ]
            .map(csvCell)
            .join(",")
        );
      });
    }
  }

  // "\uFEFF" (BOM) : permet à Excel d'afficher correctement les accents
  return "\uFEFF" + rows.join("\n") + "\n";
}

// ---------- Formatage JSON ----------

export function sessionsToJson(sessions: Session[]): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      count: sessions.length,
      sessions: sessions.map(({ userId, ...rest }) => rest), // on retire l'id interne
    },
    null,
    2 // indentation lisible
  );
}

// ---------- Opérations sur le disque ----------

export async function createExport(
  userId: string,
  sessions: Session[],
  format: ExportFormat
): Promise<ExportFileInfo> {
  const dir = userDir(userId);
  await fs.mkdir(dir, { recursive: true }); // crée le dossier s'il n'existe pas

  // ":" et "." sont interdits ou gênants dans les noms de fichiers
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const fileName = `seances-${timestamp}.${format}`;
  const filePath = path.join(dir, fileName);

  const content = format === "csv" ? sessionsToCsv(sessions) : sessionsToJson(sessions);
  await fs.writeFile(filePath, content, "utf-8");

  const stats = await fs.stat(filePath);
  return { fileName, format, sizeBytes: stats.size, createdAt: stats.mtime.toISOString() };
}

export async function listExports(userId: string): Promise<ExportFileInfo[]> {
  let files: string[];
  try {
    files = await fs.readdir(userDir(userId));
  } catch (err) {
    // Le dossier n'existe pas encore = aucun export
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }

  const infos = await Promise.all(
    files
      .filter((f) => FILE_NAME_REGEX.test(f))
      .map(async (fileName) => {
        const stats = await fs.stat(path.join(userDir(userId), fileName));
        return {
          fileName,
          format: path.extname(fileName).slice(1) as ExportFormat,
          sizeBytes: stats.size,
          createdAt: stats.mtime.toISOString(),
        };
      })
  );

  return infos.sort((a, b) => b.createdAt.localeCompare(a.createdAt)); // plus récent en premier
}

// Renvoie le chemin du fichier s'il existe ET appartient à l'utilisateur, sinon null
export async function getExportPath(userId: string, fileName: string): Promise<string | null> {
  if (!FILE_NAME_REGEX.test(fileName)) return null;

  const filePath = path.join(userDir(userId), fileName);
  try {
    await fs.access(filePath);
    return filePath;
  } catch {
    return null;
  }
}