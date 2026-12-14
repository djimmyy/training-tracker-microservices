import path from "path";
import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";

// Chemin vers le contrat partagé (racine du dépôt /proto). Surchargé par variable d'env dans Docker.
const PROTO_PATH =
  process.env.PROTO_PATH ?? path.join(__dirname, "..", "..", "..", "proto", "progression.proto");

// Adresse du Service 2 : localhost en dev, nom du Service Kubernetes plus tard
const ANALYTICS_ADDR = process.env.ANALYTICS_ADDR ?? "localhost:50051";

// Temps maximum d'attente d'une réponse
const DEADLINE_MS = 3000;

// Types TypeScript qui reproduisent les messages du .proto (en snake_case, comme le contrat)
export interface GrpcSet {
  weight_kg: number;
  reps: number;
  rpe: number;
}
export interface GrpcPerformance {
  date: string;
  sets: GrpcSet[];
}
export interface ExerciseHistory {
  exercise_name: string;
  performances: GrpcPerformance[];
}
export interface Recommendation {
  estimated_1rm: number;
  plateau_detected: boolean;
  action: string;
  suggested_weight_kg: number;
  message: string;
  exercise_name: string;
}

const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true, // IMPORTANT : garde weight_kg (sinon il devient weightKg et ne correspond plus au Python)
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});

const proto = grpc.loadPackageDefinition(packageDefinition) as any;

// Un seul client, créé au démarrage et réutilisé pour tous les appels
const client = new proto.progression.ProgressionService(
  ANALYTICS_ADDR,
  grpc.credentials.createInsecure()
);

// Transforme l'appel gRPC (style callback) en Promise, pour pouvoir utiliser await
export function getRecommendation(history: ExerciseHistory): Promise<Recommendation> {
  return new Promise((resolve, reject) => {
    const deadline = new Date(Date.now() + DEADLINE_MS);
    client.GetRecommendation(
      history,
      { deadline },
      (err: grpc.ServiceError | null, response: Recommendation) => {
        if (err) reject(err);
        else resolve(response);
      }
    );
  });
}