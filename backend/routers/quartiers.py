"""
backend/routers/quartiers.py

Routes dédiées à la carte KenitraMap :
  GET  /quartiers                          – liste tous les quartiers détectés + stats
  GET  /quartiers/{quartier_id}            – détail d'un quartier
  GET  /quartiers/{quartier_id}/clients    – clients appartenant au quartier
  GET  /quartiers/{quartier_id}/stats      – statistiques de consommation par quartier
  GET  /quartiers/{quartier_id}/predictions – prédictions ML par quartier
  GET  /quartiers/map/geojson              – GeoJSON enrichi (quartiers + clients + stats)

Détection de quartier :
  On compare le nom de chaque quartier du fichier export.geojson avec l'adresse du client
  en utilisant une correspondance floue (fuzzy matching).
  Les coordonnées GPS proviennent du GeoJSON.

Architecture :
  • MySQL  → tables clients, factures, releves, compteurs
  • GeoJSON → json/export.geojson (chargé une seule fois en mémoire via lru_cache)
  • Prédiction → agents/agent_prediction.PredictionAgent
"""

from __future__ import annotations

import json
import math
import os
import re
from functools import lru_cache
from typing import Optional

import pandas as pd
from fastapi import APIRouter, HTTPException, Query

from backend.config.database import close_connection, get_connection

# ═══════════════════════════════════════════════════════════════════
# CONFIG
# ═══════════════════════════════════════════════════════════════════

BASE_DIR    = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GEOJSON_PATH = os.getenv("GEOJSON_PATH", os.path.join(BASE_DIR, "json", "export.geojson"))

router = APIRouter(prefix="/quartiers", tags=["KenitraMap"])


# ═══════════════════════════════════════════════════════════════════
# HELPERS DB
# ═══════════════════════════════════════════════════════════════════

def _query_db(query: str, params=None) -> pd.DataFrame:
    conn = get_connection()
    if not conn:
        raise HTTPException(status_code=503, detail="Base de données inaccessible")
    try:
        return pd.read_sql(query, conn, params=params)
    finally:
        close_connection(conn)


# ═══════════════════════════════════════════════════════════════════
# GEOJSON LOADER (une seule lecture, mis en cache)
# ═══════════════════════════════════════════════════════════════════

@lru_cache(maxsize=1)
def _load_geojson() -> list[dict]:
    """
    Charge export.geojson et retourne une liste de quartiers normalisés :
      { id, nom, latitude, longitude, place }
    """
    if not os.path.exists(GEOJSON_PATH):
        raise HTTPException(
            status_code=503,
            detail=f"Fichier GeoJSON introuvable : {GEOJSON_PATH}"
        )

    with open(GEOJSON_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    quartiers = []
    for i, feature in enumerate(data.get("features", [])):
        props = feature.get("properties", {})
        geom  = feature.get("geometry", {})
        coords = geom.get("coordinates", [None, None])

        name = props.get("name") or props.get("Name") or props.get("nom")
        if not name:
            continue

        quartiers.append({
            "id":        i + 1,
            "osm_id":    props.get("@id", ""),
            "nom":       name.strip(),
            "nom_lower": _normalize(name),
            "place":     props.get("place", "suburb"),
            "longitude": coords[0] if len(coords) > 1 else None,
            "latitude":  coords[1] if len(coords) > 1 else None,
        })

    return quartiers


def _normalize(text: str) -> str:
    """Normalise un texte pour la comparaison : minuscules, sans accents, sans tirets."""
    if not text:
        return ""
    text = text.lower().strip()
    replacements = {
        "é": "e", "è": "e", "ê": "e", "ë": "e",
        "à": "a", "â": "a", "ä": "a",
        "î": "i", "ï": "i",
        "ô": "o", "ö": "o",
        "ù": "u", "û": "u", "ü": "u",
        "ç": "c",
        "-": " ", "_": " ", ".": " ",
    }
    for k, v in replacements.items():
        text = text.replace(k, v)
    return re.sub(r"\s+", " ", text).strip()


def _detect_quartier(adresse: str, quartiers: list[dict]) -> Optional[dict]:
    """
    Tente de détecter le quartier d'un client à partir de son adresse.

    Stratégie :
      1. Correspondance exacte du nom normalisé dans l'adresse normalisée
      2. Correspondance de chaque mot du nom (>= 4 lettres) présent dans l'adresse
      3. Score par sous-chaîne commune (fallback)

    Retourne le quartier ayant le meilleur score, ou None si aucune correspondance.
    """
    if not adresse:
        return None

    addr_norm = _normalize(adresse)

    best_q     = None
    best_score = 0

    for q in quartiers:
        nom_norm  = q["nom_lower"]
        nom_words = [w for w in nom_norm.split() if len(w) >= 3]

        # ── Correspondance exacte ──────────────────────────────────
        if nom_norm in addr_norm:
            score = len(nom_norm) * 3          # bonus fort
        else:
            # ── Score par mots ─────────────────────────────────────
            matched = sum(1 for w in nom_words if w in addr_norm)
            if not nom_words:
                score = 0
            else:
                ratio = matched / len(nom_words)
                score = ratio * len(nom_norm)

        if score > best_score:
            best_score = score
            best_q     = q

    # Seuil minimal : au moins 40 % des caractères du nom matchés
    if best_q and best_score >= max(4, len(best_q["nom_lower"]) * 0.4):
        return best_q

    return None


# ═══════════════════════════════════════════════════════════════════
# DONNÉES CLIENTS + DÉTECTION QUARTIERS (avec cache)
# ═══════════════════════════════════════════════════════════════════

def _get_clients_with_quartier() -> pd.DataFrame:
    """
    Récupère tous les clients avec leur dernière consommation
    et ajoute les colonnes quartier_id, quartier_nom, latitude, longitude.
    """
    query = """
    SELECT
        c.id          AS client_id,
        c.nom         AS client_nom,
        c.adresse,
        lf.tarif      AS tarif_client,
        lf.type_tarif AS type_tarif_client,
        lf.consommation AS last_consommation
    FROM clients c
    LEFT JOIN (
        SELECT
            f.client_id,
            f.tarif,
            f.type_tarif,
            f.consommation,
            r.date_nouveau,
            ROW_NUMBER() OVER (
                PARTITION BY f.client_id
                ORDER BY r.date_nouveau DESC
            ) AS rn
        FROM factures f
        JOIN releves r ON r.facture_id = f.id
    ) lf ON lf.client_id = c.id AND lf.rn = 1
    ORDER BY c.nom;
    """
    df = _query_db(query)

    quartiers = _load_geojson()

    quartier_ids  = []
    quartier_noms = []
    latitudes     = []
    longitudes    = []

    for _, row in df.iterrows():
        q = _detect_quartier(str(row.get("adresse") or ""), quartiers)
        if q:
            quartier_ids.append(q["id"])
            quartier_noms.append(q["nom"])
            latitudes.append(q["latitude"])
            longitudes.append(q["longitude"])
        else:
            quartier_ids.append(None)
            quartier_noms.append(None)
            latitudes.append(None)
            longitudes.append(None)

    df["quartier_id"]  = quartier_ids
    df["quartier_nom"] = quartier_noms
    df["latitude"]     = latitudes
    df["longitude"]    = longitudes

    return df


# ═══════════════════════════════════════════════════════════════════
# STATISTIQUES PAR QUARTIER  (agrégation SQL)
# ═══════════════════════════════════════════════════════════════════

def _get_quartier_stats_from_db() -> pd.DataFrame:
    """
    Retourne les statistiques de consommation agrégées par client
    pour que le code Python puisse les regrouper par quartier.
    """
    query = """
    SELECT
        c.id     AS client_id,
        c.adresse,
        ROUND(AVG(f.consommation), 2)    AS avg_consommation,
        ROUND(SUM(f.consommation), 2)    AS total_consommation,
        ROUND(MAX(f.consommation), 2)    AS max_consommation,
        COUNT(f.id)                       AS nb_factures,
        ROUND(SUM(f.total_ht), 2)        AS total_montant_ht,
        SUM(f.is_anomaly)                AS nb_anomalies,
        f.type_tarif
    FROM clients c
    JOIN factures f ON f.client_id = c.id
    WHERE f.consommation IS NOT NULL AND f.consommation >= 0
    GROUP BY c.id, c.adresse, f.type_tarif
    ORDER BY c.id;
    """
    # is_anomaly peut ne pas exister sur toutes les installations
    try:
        return _query_db(query)
    except Exception:
        # fallback sans is_anomaly
        fallback = """
        SELECT
            c.id     AS client_id,
            c.adresse,
            ROUND(AVG(f.consommation), 2) AS avg_consommation,
            ROUND(SUM(f.consommation), 2) AS total_consommation,
            ROUND(MAX(f.consommation), 2) AS max_consommation,
            COUNT(f.id)                    AS nb_factures,
            ROUND(SUM(f.total_ht), 2)     AS total_montant_ht,
            0                              AS nb_anomalies,
            f.type_tarif
        FROM clients c
        JOIN factures f ON f.client_id = c.id
        WHERE f.consommation IS NOT NULL AND f.consommation >= 0
        GROUP BY c.id, c.adresse, f.type_tarif
        ORDER BY c.id;
        """
        return _query_db(fallback)


def _monthly_trend_for_quartier(quartier_client_ids: list[int]) -> list[dict]:
    """Consommation mensuelle des 12 derniers mois pour un groupe de clients."""
    if not quartier_client_ids:
        return []

    placeholders = ",".join(["%s"] * len(quartier_client_ids))
    query = f"""
    SELECT
        DATE_FORMAT(r.date_ancien, '%Y-%m') AS mois,
        ROUND(SUM(f.consommation), 2)        AS total,
        ROUND(AVG(f.consommation), 2)        AS avg
    FROM factures f
    JOIN releves r ON r.facture_id = f.id
    WHERE f.client_id IN ({placeholders})
      AND r.date_ancien >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
      AND f.consommation IS NOT NULL
    GROUP BY DATE_FORMAT(r.date_ancien, '%Y-%m')
    ORDER BY mois;
    """
    df = _query_db(query, params=tuple(quartier_client_ids))
    return df.where(pd.notna(df), None).to_dict(orient="records")


# ═══════════════════════════════════════════════════════════════════
# AGRÉGATION QUARTIERS
# ═══════════════════════════════════════════════════════════════════

def _build_quartiers_aggregate() -> list[dict]:
    """
    Construit la liste des quartiers enrichis avec :
      - statistiques de consommation (avg, total, max)
      - nombre de clients
      - coordonnées GPS (depuis GeoJSON)
      - type de zone dominant
    """
    geojson_quartiers = _load_geojson()
    clients_df        = _get_clients_with_quartier()
    stats_df          = _get_quartier_stats_from_db()

    # Ajoute la détection de quartier aux stats
    def detect_qid(addr):
        q = _detect_quartier(str(addr or ""), geojson_quartiers)
        return q["id"] if q else None

    stats_df["quartier_id"] = stats_df["adresse"].apply(detect_qid)

    result = []
    for q in geojson_quartiers:
        qid = q["id"]

        # Clients de ce quartier
        q_clients = clients_df[clients_df["quartier_id"] == qid]
        client_ids = q_clients["client_id"].tolist()

        # Stats agrégées
        q_stats = stats_df[stats_df["quartier_id"] == qid]

        avg_conso   = round(float(q_stats["avg_consommation"].mean()),   2) if not q_stats.empty else None
        total_conso = round(float(q_stats["total_consommation"].sum()),  2) if not q_stats.empty else None
        max_conso   = round(float(q_stats["max_consommation"].max()),    2) if not q_stats.empty else None
        total_ht    = round(float(q_stats["total_montant_ht"].sum()),    2) if not q_stats.empty else None
        nb_anomalies = int(q_stats["nb_anomalies"].sum())                   if not q_stats.empty else 0

        # Type tarifaire dominant
        zone_type = None
        if not q_stats.empty and "type_tarif" in q_stats.columns:
            zone_type = q_stats["type_tarif"].mode().iloc[0] if not q_stats["type_tarif"].mode().empty else None

        result.append({
            "id":             qid,
            "osm_id":         q["osm_id"],
            "nom":            q["nom"],
            "place":          q["place"],
            "latitude":       q["latitude"],
            "longitude":      q["longitude"],
            "client_count":   len(client_ids),
            "client_ids":     client_ids,
            "avg_consommation":   avg_conso,
            "total_consommation": total_conso,
            "max_consommation":   max_conso,
            "total_montant_ht":   total_ht,
            "nb_anomalies":       nb_anomalies,
            "zone_type":          zone_type,
        })

    # Trier par nombre de clients décroissant
    result.sort(key=lambda x: x["client_count"], reverse=True)
    return result


# ═══════════════════════════════════════════════════════════════════
# PRÉDICTIONS PAR QUARTIER
# ═══════════════════════════════════════════════════════════════════

def _predict_quartier(client_ids: list[int], horizon: str) -> dict:
    """
    Agrège les prédictions individuelles des clients d'un quartier.
    Retourne des stats + une estimation d'évolution par rapport à la période précédente.
    """
    if not client_ids:
        return {
            "predicted_total":   None,
            "predicted_avg":     None,
            "evolution_pct":     None,
            "anomaly_risk":      "unknown",
            "confidence":        None,
            "clients_predicted": 0,
            "horizon":           horizon,
        }

    try:
        from agents.agent_prediction import PredictionAgent
        agent = PredictionAgent()
    except Exception as e:
        return {"error": f"Agent de prédiction indisponible : {e}", "horizon": horizon}

    predictions   = []
    errors        = []

    for cid in client_ids:
        try:
            pred = agent.predict_client(cid, horizon)
            if pred and "predicted_consommation" in pred:
                predictions.append(pred["predicted_consommation"])
        except Exception as e:
            errors.append(str(e))

    if not predictions:
        return {
            "predicted_total":   None,
            "predicted_avg":     None,
            "evolution_pct":     None,
            "anomaly_risk":      "unknown",
            "confidence":        None,
            "clients_predicted": 0,
            "clients_error":     len(errors),
            "horizon":           horizon,
        }

    pred_total = round(sum(predictions), 2)
    pred_avg   = round(pred_total / len(predictions), 2)

    # Consommation réelle actuelle du quartier (dernière période)
    placeholders = ",".join(["%s"] * len(client_ids))
    period_filter = "INTERVAL 1 MONTH" if horizon == "month" else "INTERVAL 1 YEAR"
    try:
        query = f"""
        SELECT ROUND(SUM(f.consommation), 2) AS current_total
        FROM factures f
        JOIN releves r ON r.facture_id = f.id
        WHERE f.client_id IN ({placeholders})
          AND r.date_ancien >= DATE_SUB(NOW(), {period_filter})
          AND f.consommation IS NOT NULL;
        """
        df = _query_db(query, params=tuple(client_ids))
        current_total = float(df.iloc[0]["current_total"] or 0)
    except Exception:
        current_total = None

    evolution_pct = None
    if current_total and current_total > 0:
        evolution_pct = round(((pred_total - current_total) / current_total) * 100, 1)

    # Risque d'anomalie : si évolution > +30 % → élevé
    if evolution_pct is not None:
        if abs(evolution_pct) > 30:
            anomaly_risk = "high"
        elif abs(evolution_pct) > 15:
            anomaly_risk = "medium"
        else:
            anomaly_risk = "low"
    else:
        anomaly_risk = "unknown"

    confidence = round(len(predictions) / len(client_ids) * 100, 1) if client_ids else None

    return {
        "predicted_total":    pred_total,
        "predicted_avg":      pred_avg,
        "current_total":      round(current_total, 2) if current_total else None,
        "evolution_pct":      evolution_pct,
        "anomaly_risk":       anomaly_risk,
        "confidence":         confidence,
        "clients_predicted":  len(predictions),
        "clients_error":      len(errors),
        "horizon":            horizon,
    }


# ═══════════════════════════════════════════════════════════════════
# ROUTES
# ═══════════════════════════════════════════════════════════════════

# ── GET /quartiers ──────────────────────────────────────────────────
@router.get("")
def list_quartiers(
    min_clients: int = Query(0, ge=0, description="Filtrer les quartiers avec au moins N clients"),
    zone_type:   Optional[str] = Query(None, description="Filtrer par type tarifaire dominant"),
):
    """
    Liste tous les quartiers de Kénitra détectés à partir du GeoJSON,
    enrichis avec les statistiques de la base de données.
    """
    quartiers = _build_quartiers_aggregate()

    if min_clients:
        quartiers = [q for q in quartiers if q["client_count"] >= min_clients]

    if zone_type:
        zt = zone_type.lower()
        quartiers = [
            q for q in quartiers
            if q.get("zone_type") and zt in str(q["zone_type"]).lower()
        ]

    # Supprimer client_ids de la réponse liste (trop verbeux)
    return [
        {k: v for k, v in q.items() if k != "client_ids"}
        for q in quartiers
    ]


# ── GET /quartiers/{quartier_id} ────────────────────────────────────
@router.get("/{quartier_id}")
def get_quartier(quartier_id: int):
    """Détail complet d'un quartier (stats + tendance mensuelle)."""
    quartiers = _build_quartiers_aggregate()
    q = next((x for x in quartiers if x["id"] == quartier_id), None)
    if not q:
        raise HTTPException(status_code=404, detail=f"Quartier {quartier_id} introuvable")

    # Tendance mensuelle
    q["monthly_trend"] = _monthly_trend_for_quartier(q["client_ids"])

    return q


# ── GET /quartiers/{quartier_id}/clients ────────────────────────────
@router.get("/{quartier_id}/clients")
def get_quartier_clients(
    quartier_id: int,
    limit:  int = Query(100, ge=1, le=500),
    offset: int = Query(0,   ge=0),
):
    """
    Retourne les clients détectés dans ce quartier,
    avec leur dernière consommation.
    """
    quartiers = _build_quartiers_aggregate()
    q = next((x for x in quartiers if x["id"] == quartier_id), None)
    if not q:
        raise HTTPException(status_code=404, detail=f"Quartier {quartier_id} introuvable")

    if not q["client_ids"]:
        return {"quartier": q["nom"], "total": 0, "clients": []}

    ids = q["client_ids"]
    placeholders = ",".join(["%s"] * len(ids))
    query = f"""
    SELECT
        c.id          AS client_id,
        c.nom         AS client_nom,
        c.adresse,
        cp.numero_compteur,
        lf.tarif      AS tarif_client,
        lf.type_tarif AS type_tarif_client,
        lf.consommation AS last_consommation,
        lf.date_nouveau AS derniere_facture
    FROM clients c
    LEFT JOIN (
        SELECT
            f.client_id,
            f.compteur_id,
            f.tarif,
            f.type_tarif,
            f.consommation,
            r.date_nouveau,
            ROW_NUMBER() OVER (
                PARTITION BY f.client_id
                ORDER BY r.date_nouveau DESC
            ) AS rn
        FROM factures f
        JOIN releves r ON r.facture_id = f.id
    ) lf ON lf.client_id = c.id AND lf.rn = 1
    LEFT JOIN compteurs cp ON cp.id = lf.compteur_id
    WHERE c.id IN ({placeholders})
    ORDER BY lf.consommation DESC
    LIMIT %s OFFSET %s;
    """
    df = _query_db(query, params=tuple(ids) + (limit, offset))

    return {
        "quartier":     q["nom"],
        "quartier_id":  quartier_id,
        "total":        len(ids),
        "limit":        limit,
        "offset":       offset,
        "clients":      df.where(pd.notna(df), None).to_dict(orient="records"),
    }


# ── GET /quartiers/{quartier_id}/stats ──────────────────────────────
@router.get("/{quartier_id}/stats")
def get_quartier_stats(quartier_id: int):
    """
    Statistiques détaillées de consommation pour un quartier :
      - agrégats globaux
      - répartition par type tarifaire
      - tendance mensuelle (12 mois)
      - anomalies détectées
    """
    quartiers = _build_quartiers_aggregate()
    q = next((x for x in quartiers if x["id"] == quartier_id), None)
    if not q:
        raise HTTPException(status_code=404, detail=f"Quartier {quartier_id} introuvable")

    ids = q["client_ids"]
    if not ids:
        return {
            "quartier": q["nom"],
            "stats": {},
            "by_type_tarif": [],
            "monthly_trend": [],
            "anomalies": [],
        }

    placeholders = ",".join(["%s"] * len(ids))

    # Répartition tarifaire
    tarif_query = f"""
    SELECT
        f.type_tarif,
        COUNT(DISTINCT f.client_id)       AS nb_clients,
        ROUND(AVG(f.consommation), 2)     AS avg_conso,
        ROUND(SUM(f.consommation), 2)     AS total_conso
    FROM factures f
    WHERE f.client_id IN ({placeholders})
      AND f.consommation IS NOT NULL
    GROUP BY f.type_tarif
    ORDER BY total_conso DESC;
    """
    tarif_df = _query_db(tarif_query, params=tuple(ids))

    # Anomalies
    try:
        anomaly_query = f"""
        SELECT
            c.id    AS client_id,
            c.nom   AS client_nom,
            c.adresse,
            f.consommation,
            r.date_ancien,
            f.type_tarif
        FROM factures f
        JOIN clients c  ON c.id = f.client_id
        JOIN releves r  ON r.facture_id = f.id
        WHERE f.client_id IN ({placeholders})
          AND f.is_anomaly = 1
        ORDER BY f.consommation DESC
        LIMIT 20;
        """
        anomaly_df = _query_db(anomaly_query, params=tuple(ids))
        anomalies = anomaly_df.where(pd.notna(anomaly_df), None).to_dict(orient="records")
    except Exception:
        anomalies = []

    monthly = _monthly_trend_for_quartier(ids)

    return {
        "quartier":      q["nom"],
        "quartier_id":   quartier_id,
        "stats": {
            "client_count":       q["client_count"],
            "avg_consommation":   q["avg_consommation"],
            "total_consommation": q["total_consommation"],
            "max_consommation":   q["max_consommation"],
            "total_montant_ht":   q["total_montant_ht"],
            "nb_anomalies":       q["nb_anomalies"],
        },
        "by_type_tarif":  tarif_df.where(pd.notna(tarif_df), None).to_dict(orient="records"),
        "monthly_trend":  monthly,
        "anomalies":      anomalies,
    }


# ── GET /quartiers/{quartier_id}/predictions ─────────────────────────
@router.get("/{quartier_id}/predictions")
def get_quartier_predictions(
    quartier_id: int,
    horizon: str = Query("month", regex="^(month|year)$"),
):
    """
    Prédictions de consommation pour tous les clients d'un quartier.

    Retourne :
      - predicted_total    : consommation totale estimée
      - predicted_avg      : consommation moyenne estimée
      - current_total      : consommation réelle de la dernière période
      - evolution_pct      : évolution prédite (%)
      - anomaly_risk       : low / medium / high / unknown
      - confidence         : % de clients pour lesquels une prédiction a pu être faite
    """
    quartiers = _build_quartiers_aggregate()
    q = next((x for x in quartiers if x["id"] == quartier_id), None)
    if not q:
        raise HTTPException(status_code=404, detail=f"Quartier {quartier_id} introuvable")

    pred = _predict_quartier(q["client_ids"], horizon)
    return {
        "quartier":    q["nom"],
        "quartier_id": quartier_id,
        "latitude":    q["latitude"],
        "longitude":   q["longitude"],
        **pred,
    }


# ── GET /quartiers/map/geojson ──────────────────────────────────────
@router.get("/map/geojson")
def get_map_geojson():
    """
    Retourne un GeoJSON FeatureCollection enrichi :
    chaque Feature représente un quartier avec toutes ses stats en propriétés.
    Utilisé directement par Leaflet / Maplibre côté frontend.
    """
    quartiers = _build_quartiers_aggregate()

    features = []
    for q in quartiers:
        if q["latitude"] is None or q["longitude"] is None:
            continue

        features.append({
            "type": "Feature",
            "geometry": {
                "type": "Point",
                "coordinates": [q["longitude"], q["latitude"]],
            },
            "properties": {
                "id":                  q["id"],
                "osm_id":              q["osm_id"],
                "nom":                 q["nom"],
                "place":               q["place"],
                "client_count":        q["client_count"],
                "avg_consommation":    q["avg_consommation"],
                "total_consommation":  q["total_consommation"],
                "max_consommation":    q["max_consommation"],
                "total_montant_ht":    q["total_montant_ht"],
                "nb_anomalies":        q["nb_anomalies"],
                "zone_type":           q["zone_type"],
            },
        })

    return {
        "type":     "FeatureCollection",
        "features": features,
        "meta": {
            "total_quartiers":       len(features),
            "total_clients_mapped":  sum(q["client_count"] for q in quartiers),
        },
    }