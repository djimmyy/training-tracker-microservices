"""Simule le Service 1 : dépose des événements seance_creee dans Redis."""
import json
import os
from datetime import date, timedelta

import redis

r = redis.Redis(host=os.getenv("REDIS_HOST", "localhost"), port=6379, decode_responses=True)

lundi = date.today() - timedelta(days=date.today().weekday())

SEANCES = [
    # (jour de la semaine, exercices avec la meilleure série)
    (0, [{"nom": "Squat", "weight_kg": 100, "reps": 5}, {"nom": "Bench press", "weight_kg": 80, "reps": 8}]),
    (2, [{"nom": "Squat", "weight_kg": 102.5, "reps": 5}]),                 # record au squat
    (4, [{"nom": "Bench press", "weight_kg": 82.5, "reps": 8}]),            # record au bench
    (5, [{"nom": "Squat", "weight_kg": 100, "reps": 4}]),                   # pas de record, 4e jour
]

for decalage, exercices in SEANCES:
    evenement = {
        "user_id": "3",
        "date": (lundi + timedelta(days=decalage)).isoformat(),
        "objectif_semaine": "4",
        "exercices": json.dumps(exercices),
    }
    msg_id = r.xadd("seances", evenement)
    print(f"Événement déposé : {msg_id} {evenement['date']}")

print("\nNotifications de l'utilisateur 3 (après quelques secondes) :")
print("  redis-cli LRANGE notifications:3 0 -1")