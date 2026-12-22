import json
import logging
import os
import time
from datetime import date, datetime

import redis

REDIS_HOST = os.getenv("REDIS_HOST", "localhost")
REDIS_PORT = int(os.getenv("REDIS_PORT", "6379"))

STREAM = "seances"              # stream où le Service 1 dépose les événements
GROUP = "notifications"         # groupe de consommateurs du Service 3
CONSUMER = os.getenv("CONSUMER_NAME", "service3")
MAX_NOTIFICATIONS = 20          # notifications gardées par utilisateur

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("service3")


def estimer_1rm(poids, reps):
    """1RM estimé avec la formule d'Epley (même formule que le Service 2)."""
    if poids <= 0 or reps <= 0:
        return 0.0
    return poids * (1 + reps / 30)


def ajouter_notification(r, user_id, type_notif, message):
    """Range une notification dans la liste Redis de l'utilisateur."""
    notif = {
        "type": type_notif,
        "message": message,
        "created_at": datetime.now().isoformat(timespec="seconds"),
    }
    cle = f"notifications:{user_id}"
    r.lpush(cle, json.dumps(notif, ensure_ascii=False))   # la plus récente en premier
    r.ltrim(cle, 0, MAX_NOTIFICATIONS - 1)
    logger.info("Notification pour l'utilisateur %s : %s", user_id, message)
    logger.info("E-mail simulé envoyé à l'utilisateur %s", user_id)


def verifier_records(r, user_id, exercices):
    """Compare le 1RM de chaque exercice au record stocké, et notifie s'il est battu."""
    cle = f"records:{user_id}"
    for ex in exercices:
        nom = ex.get("nom")
        rm = round(estimer_1rm(float(ex.get("weight_kg", 0)), int(ex.get("reps", 0))), 1)
        if not nom or rm <= 0:
            continue

        ancien = r.hget(cle, nom)
        if ancien is None:
            r.hset(cle, nom, rm)               # premier passage : on enregistre sans notifier
        elif rm > float(ancien):
            r.hset(cle, nom, rm)
            ajouter_notification(
                r, user_id, "RECORD",
                f"Nouveau record au {nom} : 1RM estimé {rm} kg (avant {float(ancien)} kg)",
            )


def verifier_objectif(r, user_id, jour, objectif):
    """Compte les jours d'entraînement de la semaine et notifie quand l'objectif est atteint."""
    if objectif <= 0:
        return
    annee, semaine, _ = date.fromisoformat(jour).isocalendar()
    cle = f"seances_semaine:{user_id}:{annee}-W{semaine:02d}"

    nouveau_jour = r.sadd(cle, jour)           # 1 si ce jour n'était pas encore compté
    r.expire(cle, 60 * 60 * 24 * 14)           # nettoyage automatique après 2 semaines
    nb = r.scard(cle)

    if nouveau_jour and nb == objectif:
        ajouter_notification(
            r, user_id, "OBJECTIF",
            f"Objectif atteint : {nb}/{objectif} séances cette semaine",
        )


def traiter_evenement(r, champs):
    """Traite un événement seance_creee."""
    user_id = champs["user_id"]
    jour = champs.get("date") or date.today().isoformat()
    objectif = int(champs.get("objectif_semaine") or 0)
    exercices = json.loads(champs.get("exercices") or "[]")

    logger.info("Séance reçue : utilisateur %s, %s, %d exercices", user_id, jour, len(exercices))
    verifier_records(r, user_id, exercices)
    verifier_objectif(r, user_id, jour, objectif)


def connecter():
    """Se connecte à Redis en réessayant (Redis ou le proxy Istio peuvent démarrer après nous)."""
    r = redis.Redis(
        host=REDIS_HOST,
        port=REDIS_PORT,
        decode_responses=True,
        socket_timeout=15,          # plus long que l'attente de XREADGROUP (5 s)
        socket_connect_timeout=5,
        socket_keepalive=True,
        health_check_interval=30,   # vérifie la connexion avant de la réutiliser
    )
    while True:
        try:
            r.ping()
            logger.info("Connecté à Redis sur %s:%s", REDIS_HOST, REDIS_PORT)
            return r
        except (redis.exceptions.ConnectionError, redis.exceptions.TimeoutError):
            logger.warning("Redis indisponible, nouvelle tentative dans 3 s…")
            time.sleep(3)


def creer_groupe(r):
    """Crée le groupe de consommateurs s'il n'existe pas déjà."""
    try:
        r.xgroup_create(STREAM, GROUP, id="0", mkstream=True)
        logger.info("Groupe '%s' créé sur le stream '%s'", GROUP, STREAM)
    except redis.exceptions.ResponseError as e:
        if "BUSYGROUP" not in str(e):
            raise


def lire_et_traiter(r, depart, block=None):
    """Lit des événements (depart='0' : en attente, '>' : nouveaux) et les traite."""
    reponses = r.xreadgroup(GROUP, CONSUMER, {STREAM: depart}, count=10, block=block)
    nb = 0
    for _stream, messages in reponses or []:
        for msg_id, champs in messages:
            try:
                traiter_evenement(r, champs)
            except Exception:
                logger.exception("Événement %s invalide, ignoré", msg_id)
            r.xack(STREAM, GROUP, msg_id)       # confirme : ne sera pas relu
            nb += 1
    return nb


def main():
    r = connecter()
    creer_groupe(r)

    # Événements reçus mais pas confirmés avant un arrêt brutal
    while lire_et_traiter(r, "0"):
        pass

    logger.info("Service 3 Notifications en écoute sur le stream '%s'", STREAM)
    while True:
        try:
            lire_et_traiter(r, ">", block=5000)
        except (redis.exceptions.ConnectionError, redis.exceptions.TimeoutError):
            logger.warning("Connexion à Redis perdue, reconnexion…")
            time.sleep(3)
            r = connecter()
            creer_groupe(r)
        except redis.exceptions.ResponseError as e:
            if "NOGROUP" in str(e):
                # Redis a redémarré et a perdu le groupe (pas de disque) : on le recrée
                logger.warning("Groupe de consommateurs perdu, recréation…")
                creer_groupe(r)
            else:
                raise


if __name__ == "__main__":
    main()