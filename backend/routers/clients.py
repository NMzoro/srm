"""
backend/routers/clients.py
Routes : GET /clients, GET /clients/{id}, GET /clients/{id}/factures, GET /clients/{id}/predictions
"""
from fastapi import APIRouter, HTTPException, Query
import pandas as pd
import os

from backend.config.database import get_connection, close_connection

router = APIRouter(prefix="/clients", tags=["Clients"])

DATASET_PATH = os.getenv("DATASET_PATH", "dataset/feature_engineered_dataset.csv")


def _query_db(query: str, params=None):
    conn = get_connection()
    if not conn:
        raise HTTPException(status_code=503, detail="Base de données inaccessible")
    try:
        df = pd.read_sql(query, conn, params=params)
        return df
    finally:
        close_connection(conn)


# ─── GET /clients ───────────────────────────────────────────
@router.get("")
def list_clients():
    """Liste tous les clients avec leur dernière consommation."""
    
    query = """
    SELECT
        c.id AS client_id,
        c.nom AS client_nom,
        c.adresse,
        cp.numero_compteur,

        lf.tarif AS tarif_client,
        lf.type_tarif AS type_tarif_client,
        lf.consommation AS last_consommation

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
        JOIN releves r
            ON r.facture_id = f.id

    ) lf
    ON lf.client_id = c.id
    AND lf.rn = 1

    LEFT JOIN compteurs cp
        ON cp.id = lf.compteur_id

    ORDER BY c.nom;
    """

    df = _query_db(query)

    return df.where(pd.notna(df), None).to_dict(orient="records")

# ─── GET /clients/{client_id} ───────────────────────────────
@router.get("/{client_id}")
def get_client(client_id: int):
    """Détail d'un client."""
    query = """
    SELECT
        c.id          AS client_id,
        c.nom         AS client_nom,
        c.adresse,
        cp.numero_compteur,
        f.tarif       AS tarif_client,
        f.type_tarif  AS type_tarif_client,
        f.consommation AS last_consommation,
        f.nb_jours,
        f.total_ht
    FROM clients c
    LEFT JOIN (
        SELECT f1.*
        FROM factures f1
        INNER JOIN (
            SELECT client_id, MAX(id) AS max_id
            FROM factures
            GROUP BY client_id
        ) latest ON f1.id = latest.max_id
    ) f ON f.client_id = c.id
    LEFT JOIN compteurs cp ON cp.id = f.compteur_id
    WHERE c.id = %s;
    """
    df = _query_db(query, params=(client_id,))
    if df.empty:
        raise HTTPException(status_code=404, detail=f"Client {client_id} introuvable")
    return df.where(pd.notna(df), None).to_dict(orient="records")[0]


# ─── GET /clients/{client_id}/factures ──────────────────────
@router.get("/{client_id}/factures")
def get_client_factures(client_id: int):
    """Historique complet des factures d'un client."""

    query = """
    SELECT
        f.id          AS facture_id,
        f.consommation,
        f.nb_jours,
        f.total_ht,
        f.tarif,
        f.type_tarif,
        f.code_releve,
        r.date_ancien,
        r.date_nouveau,
        r.ancien_index,
        r.nouvel_index
    FROM factures f
    JOIN releves r ON r.facture_id = f.id
    WHERE f.client_id = %s
    ORDER BY r.date_ancien DESC;
    """

    df = _query_db(query, params=(client_id,))

    return df.where(pd.notna(df), None).to_dict(orient="records")

# ─── GET /clients/{client_id}/predictions ───────────────────
@router.get("/{client_id}/predictions")
def get_client_predictions(
    client_id: int,
    horizon: str = Query("month", regex="^(month|year)$"),
):
    """Prédiction de consommation pour un client."""
    try:
        from agents.agent_prediction import PredictionAgent
        agent = PredictionAgent()
        return agent.predict_client(client_id, horizon)
    except FileNotFoundError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))