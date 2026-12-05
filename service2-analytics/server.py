import logging
import os
from concurrent import futures

import grpc

import logic
import progression_pb2_grpc

PORT = os.getenv("PORT", "50051")

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("service2")


class ProgressionService(progression_pb2_grpc.ProgressionServiceServicer):

    def GetRecommendation(self, request, context):
        logger.info("Demande reçue pour '%s' (%d séances)",
                    request.exercise_name, len(request.sessions))
        try:
            reco = logic.recommander(request)
            logger.info("Réponse : %s, %.1f kg", reco.action, reco.suggested_weight_kg)
            return reco
        except Exception:
            logger.exception("Erreur pendant le calcul")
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