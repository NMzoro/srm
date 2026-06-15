"""
backend/routers/dashboard.py
Route : GET /dashboard/stats
"""
import os
from fastapi import APIRouter, HTTPException
import pandas as pd
from backend.config.database import get_connection, close_connection

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


def _query_db(query: str, params=None):
    conn = get_connection()
    if not conn:
        raise HTTPException(status_code=503, detail="Base de données inaccessible")
    try:
        return pd.read_sql(query, conn, params=params)
    finally:
        close_connection(conn)


@router.get("/stats")
def dashboard_stats():
    """Statistiques globales pour le dashboard."""
    stats = {}

    # Total clients
    df = _query_db("SELECT COUNT(*) AS total FROM clients;")
    stats["total_clients"] = int(df.iloc[0]["total"])

    # Total factures
    df = _query_db("SELECT COUNT(*) AS total FROM factures;")
    stats["total_factures"] = int(df.iloc[0]["total"])

    # Consommation totale & moyenne
    df = _query_db("SELECT ROUND(SUM(consommation),2) AS total, ROUND(AVG(consommation),2) AS avg FROM factures WHERE consommation IS NOT NULL;")
    stats["total_consommation_kwh"] = float(df.iloc[0]["total"] or 0)
    stats["avg_consommation_kwh"]   = float(df.iloc[0]["avg"] or 0)

    # Répartition par type tarifaire
    df = _query_db("SELECT type_tarif, COUNT(*) AS n FROM factures GROUP BY type_tarif ORDER BY n DESC;")
    stats["by_type_tarif"] = df.where(pd.notna(df), None).to_dict(orient="records")

    # Consommation mensuelle (12 derniers mois)
    df = _query_db("""
        SELECT
            DATE_FORMAT(r.date_ancien, '%Y-%m') AS mois,
            ROUND(SUM(f.consommation), 2) AS total
        FROM factures f
        JOIN releves r ON r.facture_id = f.id
        WHERE r.date_ancien >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
        GROUP BY DATE_FORMAT(r.date_ancien, '%Y-%m')
        ORDER BY mois;
    """)
    stats["monthly_consumption"] = df.where(pd.notna(df), None).to_dict(orient="records")

    # Top 5 consommateurs
    df = _query_db("""
        SELECT c.nom AS client_nom, ROUND(SUM(f.consommation),2) AS total
        FROM factures f JOIN clients c ON c.id = f.client_id
        GROUP BY c.id, c.nom
        ORDER BY total DESC LIMIT 5;
    """)
    stats["top5_clients"] = df.where(pd.notna(df), None).to_dict(orient="records")

    return stats