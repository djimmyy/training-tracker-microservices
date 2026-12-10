import grpc

import progression_pb2
import progression_pb2_grpc


def serie(poids, reps, rpe=0):
    return progression_pb2.SetEntry(weight_kg=poids, reps=reps, rpe=rpe)


def seance(date, *series):
    return progression_pb2.Session(date=date, sets=list(series))


def historique(*seances):
    return progression_pb2.ExerciseHistory(exercise_name="Squat", sessions=list(seances))


# (nom du cas, historique envoyé, action attendue, poids attendu)
CAS = [
    (
        "1. Séance confortable -> on augmente",
        historique(
            seance("2026-12-01", serie(100, 5, 7), serie(100, 5, 8)),
        ),
        "INCREASE_WEIGHT", 102.5,
    ),
    (
        "2. Effort trop élevé -> une rep de plus",
        historique(
            seance("2026-12-01", serie(100, 5, 8), serie(100, 5, 10)),
        ),
        "ADD_REP", 100,
    ),
    (
        "3. RPE non saisi -> prudence",
        historique(
            seance("2026-12-01", serie(100, 5), serie(100, 5)),
        ),
        "ADD_REP", 100,
    ),
    (
        "4. Stagnation sur 3 séances -> deload",
        historique(
            seance("2026-11-10", serie(90, 5, 7)),
            seance("2026-11-13", serie(95, 5, 7)),
            seance("2026-11-17", serie(100, 5, 8)),
            seance("2026-11-20", serie(100, 5, 9)),
            seance("2026-11-24", serie(100, 4, 9)),
            seance("2026-11-27", serie(100, 5, 9)),
        ),
        "DELOAD", 90,
    ),
    (
        "5. Beaucoup de séances mais progression -> on augmente",
        historique(
            seance("2026-11-10", serie(90, 5, 7)),
            seance("2026-11-13", serie(95, 5, 7)),
            seance("2026-11-17", serie(100, 5, 8)),
            seance("2026-11-20", serie(102.5, 5, 8)),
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
            seance("2026-11-28"),
            seance("2026-12-01", serie(100, 5, 7)),
        ),
        "INCREASE_WEIGHT", 102.5,
    ),
    (
        "8. Séries invalides (0 kg, 0 rep) ignorées",
        historique(
            seance("2026-12-01", serie(0, 5, 7), serie(100, 0, 7), serie(100, 5, 7)),
        ),
        "INCREASE_WEIGHT", 102.5,
    ),
    (
        "9. Deload arrondi à 2,5 kg",
        historique(
            seance("2026-11-10", serie(85, 5, 7)),
            seance("2026-11-13", serie(92.5, 5, 8)),
            seance("2026-11-17", serie(92.5, 5, 9)),
            seance("2026-11-20", serie(92.5, 4, 9)),
            seance("2026-11-24", serie(92.5, 5, 9)),
        ),
        "DELOAD", 82.5,
    ),
]


def main():
    reussis = 0
    with grpc.insecure_channel("localhost:50051") as channel:
        stub = progression_pb2_grpc.ProgressionServiceStub(channel)

        for nom, hist, action_attendue, poids_attendu in CAS:
            r = stub.GetRecommendation(hist)
            ok = r.action == action_attendue and abs(r.suggested_weight_kg - poids_attendu) < 0.01
            reussis += ok

            print(f"[{'OK' if ok else 'ÉCHEC'}] {nom}")
            print(f"    reçu    : {r.action}, {r.suggested_weight_kg} kg, 1RM {r.estimated_1rm}")
            if not ok:
                print(f"    attendu : {action_attendue}, {poids_attendu} kg")
            print(f"    message : {r.message}\n")

    print(f"{reussis}/{len(CAS)} cas réussis")


if __name__ == "__main__":
    main()