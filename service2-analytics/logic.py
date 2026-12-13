def estimer_1rm(poids, reps):
    
    if reps <= 0:
        raise ValueError("Le nombre de répétitions doit être supérieur à zéro.")
    
    return poids * (1 + reps / 30)


def meilleur_1rm(session):
    """Meilleur 1RM estimé parmi les séries d'une séance (0 si aucune série valide)."""
    meilleur = 0.0

    for set in session.sets:
        if set.weight_kg <= 0 or set.reps <= 0:
            continue  # série invalide ou vide : on l'ignore

        current_1rm = estimer_1rm(set.weight_kg, set.reps)
        if current_1rm > meilleur:
            meilleur = current_1rm

    return meilleur

def detecter_stagnation(sessions):
    """
    Renvoie True si les 3 dernières séances n'ont pas dépassé
    le meilleur 1RM atteint avant elles.
    `sessions` est triée de la plus ancienne à la plus récente.
    """
   
    # 1. Un 1RM par séance, en ignorant les séances vides
    valeurs = [meilleur_1rm(s) for s in sessions]
    valeurs = [v for v in valeurs if v > 0]

    # 2. Il faut au moins 1 séance de référence + 3 séances récentes
    if len(valeurs) < NB_SEANCES_STAGNATION + 1:
        return False

    # 3. Séparer l'historique en deux parties
    avant = valeurs[:-NB_SEANCES_STAGNATION]       # tout sauf les 3 dernières
    recentes = valeurs[-NB_SEANCES_STAGNATION:]    # les 3 dernières

    # 4. Stagnation si les récentes n'ont pas battu le record d'avant
    return max(recentes) <= max(avant)

import progression_pb2

NB_SEANCES_STAGNATION = 3
RPE_MAX_POUR_AUGMENTER = 8      # effort jugé "confortable"
INCREMENT_KG = 2.5
RATIO_DELOAD = 0.9              # 90 % de la charge


def arrondir_2_5(poids):
    """Arrondit au 2,5 kg le plus proche (les disques vont par 1,25 kg de chaque côté)."""
    return round(poids / 2.5) * 2.5


def poids_de_travail(session):
    """Charge la plus lourde utilisée pendant la séance."""
    return max((s.weight_kg for s in session.sets if s.weight_kg > 0), default=0.0)


def effort_confortable(session):
    """True si toutes les séries ont un RPE connu et <= 8."""
    rpes = [s.rpe for s in session.sets if s.reps > 0]
    if not rpes or any(r == 0 for r in rpes):   # 0 = RPE non renseigné
        return False
    return all(r <= RPE_MAX_POUR_AUGMENTER for r in rpes)


def recommander(history):
    """Construit la recommandation à partir d'un ExerciseHistory."""
    # 1. Garder uniquement les séances qui contiennent au moins une série valide
    sessions = [s for s in history.performances if meilleur_1rm(s) > 0]

    if not sessions:
        return progression_pb2.Recommendation(
            exercise_name=history.exercise_name,
            action="ADD_REP",
            message="Pas encore de séance enregistrée pour cet exercice.",
        )

    derniere = sessions[-1]
    rm = round(meilleur_1rm(derniere), 1)
    poids = poids_de_travail(derniere)

    # 2. Stagnation : on allège
    if detecter_stagnation(sessions):
        poids_deload = arrondir_2_5(poids * RATIO_DELOAD)
        return progression_pb2.Recommendation(
            exercise_name=history.exercise_name,
            estimated_1rm=rm,
            plateau_detected=True,
            action="DELOAD",
            suggested_weight_kg=poids_deload,
            message=f"Pas de progrès sur {NB_SEANCES_STAGNATION} séances : "
                    f"semaine plus légère à {poids_deload} kg.",
        )

    # 3. Séance réussie avec un effort modéré : on monte la charge
    if effort_confortable(derniere):
        nouveau_poids = poids + INCREMENT_KG
        return progression_pb2.Recommendation(
            exercise_name=history.exercise_name,
            estimated_1rm=rm,
            plateau_detected=False,
            action="INCREASE_WEIGHT",
            suggested_weight_kg=nouveau_poids,
            message=f"Bonne séance, passe à {nouveau_poids} kg.",
        )

    # 4. Sinon : même poids, une répétition de plus
    return progression_pb2.Recommendation(
        exercise_name=history.exercise_name,
        estimated_1rm=rm,
        plateau_detected=False,
        action="ADD_REP",
        suggested_weight_kg=poids,
        message=f"Garde {poids} kg et vise une répétition de plus par série.",
    )