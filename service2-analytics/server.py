import logging
import os
from concurrent import futures

import grpc

import logic
import progression_pb2
import progression_pb2_grpc

PORT = os.getenv("PORT", "50051")

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("service2")


class ProgressionService(progression_pb2_grpc.ProgressionServiceServicer):

    def GetRecommendation(self, request, context):
        """Recommandation pour un seul exercice."""
        logger.info("Demande reçue pour '%s' (%d séances)",
                    request.exercise_name, len(request.performances))
        try:
            reco = logic.recommander(request)
            logger.info("Réponse : %s, %.1f kg", reco.action, reco.suggested_weight_kg)
            return reco
        except Exception:
            logger.exception("Erreur pendant le calcul")
            context.abort(grpc.StatusCode.INTERNAL, "Erreur interne du service d'analyse")

    def GetSessionRecommendations(self, request, context):
        """Recommandations pour tous les exercices d'une séance, en un appel."""
        logger.info("Séance reçue : %d exercices", len(request.exercises))
        try:
            recos = [logic.recommander(h) for h in request.exercises]
            for r in recos:
                logger.info("  %s : %s, %.1f kg", r.exercise_name, r.action, r.suggested_weight_kg)
            return progression_pb2.SessionRecommendations(recommendations=recos)
        except Exception:
            logger.exception("Erreur pendant le calcul de la séance")
            context.abort(grpc.StatusCode.INTERNAL, "Erreur interne du service d'analyse")


def serve():
    server = grpc.server(futures.ThreadPoolExecutor(max_workers=10))
    progression_pb2_grpc.add_ProgressionServiceServicer_to_server(ProgressionService(), server)
    server.add_insecure_port(f"[::]:{PORT}")
    server.start()
    logger.info("Service 2 démarré sur le port %s", PORT)
    server.wait_for_termination()


if __name__ == "__main__":
    serve()