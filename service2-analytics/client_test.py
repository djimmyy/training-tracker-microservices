import grpc

import progression_pb2
import progression_pb2_grpc


def serie(poids, reps, rpe=0):
    return progression_pb2.SetEntry(weight_kg=poids, reps=reps, rpe=rpe)


def performance(date, *series):
    return progression_pb2.ExercisePerformance(date=date, sets=list(series))


def historique(*performances, nom="Squat"):
    return progression_pb2.ExerciseHistory(exercise_name=nom, performances=list(performances))


# (nom du cas, historique envoyé, action attendue, poids attendu)
CAS = [
    (
        "1. Séance confortable -> on augmente",
        historique(
            performance("2026-12-01", serie(100, 5, 7), serie(100, 5, 8)),
        ),
        "INCREASE_WEIGHT", 102.5,
    ),
    (
        "2. Effort trop élevé -> une rep de plus",
        historique(
            performance("2026-12-01", serie(100, 5, 8), serie(100, 5, 10)),
        ),
        "ADD_REP", 100,
    ),
    (
        "3. RPE non saisi -> prudence",
        historique(
            performance("2026-12-01", serie(100, 5), serie(100, 5)),
        ),
        "ADD_REP", 100,
    ),
    (
        "4. Stagnation sur 3 séances -> deload",
        historique(
            performance("2026-11-10", serie(90, 5, 7)),
            performance("2026-11-13", serie(95, 5, 7)),
            performance("2026-11-17", serie(100, 5, 8)),
            performance("2026-11-20", serie(100, 5, 9)),
            performance("2026-11-24", serie(100, 4, 9)),
            performance("2026-11-27", serie(100, 5, 9)),
        ),
        "DELOAD", 90,
    ),
    (
        "5. Beaucoup de séances mais progression -> on augmente",
        historique(
            performance("2026-11-10", serie(90, 5, 7)),
            performance("2026-11-13", serie(95, 5, 7)),
            performance("2026-11-17", serie(100, 5, 8)),
            performance("2026-11-20", serie(102.5, 5, 8)),
        ),
        "INCREASE_WEIGHT", 105,
    ),
    (
        "6. Historique vide -> message par défaut",
        historique(),
        "ADD_REP", 0,
    ),
    (
        "7. Séance vide ignorée",
        historique(
            performance("2026-11-28"),
            performance("2026-12-01", serie(100, 5, 7)),
        ),
        "INCREASE_WEIGHT", 102.5,
    ),
    (
        "8. Séries invalides (0 kg, 0 rep) ignorées",
        historique(
            performance("2026-12-01", serie(0, 5, 7), serie(100, 0, 7), serie(100, 5, 7)),
        ),
        "INCREASE_WEIGHT", 102.5,
    ),
    (
        "9. Deload arrondi à 2,5 kg",
        historique(
            performance("2026-11-10", serie(85, 5, 7)),
            performance("2026-11-13", serie(92.5, 5, 8)),
            performance("2026-11-17", serie(92.5, 5, 9)),
            performance("2026-11-20", serie(92.5, 4, 9)),
            performance("2026-11-24", serie(92.5, 5, 9)),
        ),
        "DELOAD", 82.5,
    ),
]


# Séance complète : un historique par exercice pratiqué ce jour-là
# (nom de l'exercice, action attendue, poids attendu)
SEANCE_ATTENDUE = [
    ("Bench press", "INCREASE_WEIGHT", 82.5),
    ("Incline press", "ADD_REP", 60),
    ("Squat", "DELOAD", 90),
]

SEANCE_DU_JOUR = progression_pb2.SessionRequest(exercises=[
    historique(
        performance("2026-12-01", serie(80, 8, 7), serie(80, 8, 8)),
        nom="Bench press",
    ),
    historique(
        performance("2026-12-01", serie(60, 10, 9), serie(60, 9, 10)),
        nom="Incline press",
    ),
    historique(
        performance("2026-11-10", serie(90, 5, 7)),
        performance("2026-11-13", serie(95, 5, 7)),
        performance("2026-11-17", serie(100, 5, 8)),
        performance("2026-11-20", serie(100, 5, 9)),
        performance("2026-11-24", serie(100, 4, 9)),
        performance("2026-11-27", serie(100, 5, 9)),
        nom="Squat",
    ),
])


def verifier(r, action_attendue, poids_attendu):
    return r.action == action_attendue and abs(r.suggested_weight_kg - poids_attendu) < 0.01


def tester_exercices(stub):
    """Teste GetRecommendation, un exercice à la fois."""
    reussis = 0
    print("=== GetRecommendation : un exercice ===\n")

    for nom, hist, action_attendue, poids_attendu in CAS:
        r = stub.GetRecommendation(hist)
        ok = verifier(r, action_attendue, poids_attendu)
        reussis += ok

        print(f"[{'OK' if ok else 'ÉCHEC'}] {nom}")
        print(f"    reçu    : {r.action}, {r.suggested_weight_kg} kg, 1RM {r.estimated_1rm}")
        if not ok:
            print(f"    attendu : {action_attendue}, {poids_attendu} kg")
        print(f"    message : {r.message}\n")

    return reussis, len(CAS)


def tester_seance(stub):
    """Teste GetSessionRecommendations, toute une séance en un appel."""
    reussis = 0
    print("=== GetSessionRecommendations : séance complète ===\n")

    reponse = stub.GetSessionRecommendations(SEANCE_DU_JOUR)

    if len(reponse.recommendations) != len(SEANCE_ATTENDUE):
        print(f"[ÉCHEC] {len(reponse.recommendations)} recommandations reçues, "
              f"{len(SEANCE_ATTENDUE)} attendues\n")
        return 0, len(SEANCE_ATTENDUE)

    for r, (nom_attendu, action_attendue, poids_attendu) in zip(reponse.recommendations, SEANCE_ATTENDUE):
        ok = r.exercise_name == nom_attendu and verifier(r, action_attendue, poids_attendu)
        reussis += ok

        print(f"[{'OK' if ok else 'ÉCHEC'}] {r.exercise_name:15} -> {r.action:16} {r.suggested_weight_kg} kg")
        if not ok:
            print(f"    attendu : {nom_attendu}, {action_attendue}, {poids_attendu} kg")

    print()
    return reussis, len(SEANCE_ATTENDUE)


def main():
    with grpc.insecure_channel("localhost:50051") as channel:
        stub = progression_pb2_grpc.ProgressionServiceStub(channel)

        ok1, total1 = tester_exercices(stub)
        ok2, total2 = tester_seance(stub)

    print(f"Exercices seuls : {ok1}/{total1} cas réussis")
    print(f"Séance complète : {ok2}/{total2} exercices réussis")


if __name__ == "__main__":
    main()