"""
agents/agent_prediction.py
Agent de prédiction de la consommation électrique.
NOUVEAU : cet agent était manquant dans le pipeline original.
Il utilise le meilleur modèle entraîné pour prédire :
  - la consommation du mois prochain
  - la consommation de l'année prochaine (somme des 12 prochains mois)
Il classe la prédiction en : low / medium / high
"""
import os
import json
import warnings

import joblib
import numpy as np
import pandas as pd

from backend.config.database import close_connection, get_connection

warnings.filterwarnings("ignore")

MODELS_DIR = os.getenv("MODELS_DIR", "models_store")
DATASET_PATH = os.getenv("DATASET_PATH", "dataset/feature_engineered_dataset.csv")

CATEGORIES = {
    "low":    (0,   200),
    "medium": (200, 500),
    "high":   (500, float("inf")),
}

AVAILABLE_MODELS = ["lightgbm", "xgboost", "random_forest", "ridge"]


def _classify(value: float) -> str:
    for cat, (lo, hi) in CATEGORIES.items():
        if lo <= value < hi:
            return cat
    return "high"


def _load_best_model_name() -> str:
    """Lit best_model.json si disponible, sinon utilise LightGBM."""
    path = os.path.join("model_comparison_reports", "best_model.json")
    if os.path.exists(path):
        with open(path, "r") as f:
            name = json.load(f).get("best_model", "lightgbm")
        # Normalise le nom
        name = name.lower().replace(" ", "_")
        mapping = {
            "lightgbm": "lightgbm",
            "xgboost": "xgboost",
            "random_forest": "random_forest",
            "ridge_regression": "ridge",
            "ridge": "ridge",
        }
        return mapping.get(name, "lightgbm")
    return "lightgbm"


def _load_model(model_name: str) -> dict:
    path = os.path.join(MODELS_DIR, f"{model_name}.pkl")
    if not os.path.exists(path):
        raise FileNotFoundError(f"Modèle non trouvé: {path}")
    return joblib.load(path)


def _load_client_data(client_id: int) -> pd.DataFrame:
    """Charge l'historique feature-engineered d'un client depuis le CSV."""
    if not os.path.exists(DATASET_PATH):
        raise FileNotFoundError(f"Dataset introuvable: {DATASET_PATH}")
    df = pd.read_csv(DATASET_PATH, low_memory=False)
    df["date_ancien"] = pd.to_datetime(df["date_ancien"], errors="coerce")
    client_df = df[df["client_id"] == client_id].sort_values("date_ancien")
    if client_df.empty:
        raise ValueError(f"Aucune donnée pour client_id={client_id}")
    return client_df


def _build_prediction_row(client_df: pd.DataFrame, features: list) -> pd.DataFrame:
    """
    Construit une ligne de features pour la prédiction du prochain mois
    en utilisant les dernières valeurs connues + lags décalés.
    """
    last = client_df.iloc[-1].copy()
    row = {}
    for feat in features:
        if feat in last.index:
            row[feat] = last[feat]
        else:
            row[feat] = np.nan

    # Mise à jour des lags pour pointer vers le futur
    row["conso_lag_1"]    = last.get("consommation", np.nan)
    row["conso_lag_12"]   = client_df.iloc[-12]["consommation"] if len(client_df) >= 12 else last.get("consommation", np.nan)
    row["conso_mean_3m"]  = client_df["consommation"].iloc[-3:].mean()  if len(client_df) >= 3  else last.get("consommation", np.nan)
    row["conso_mean_12m"] = client_df["consommation"].iloc[-12:].mean() if len(client_df) >= 12 else last.get("consommation", np.nan)

    # Prochain mois (calendrier)
    last_date = client_df["date_ancien"].iloc[-1]
    next_month = last_date + pd.DateOffset(months=1)
    row["mois"]   = next_month.month
    row["annee"]  = next_month.year

    from agents.agent_data_collection import get_season, weekend_count_in_month
    row["season"] = get_season(next_month.month)
    row["weekend_count_in_month"] = weekend_count_in_month(next_month)

    return pd.DataFrame([row])


class PredictionAgent:

    def __init__(self, model_name: str | None = None):
        self.model_name = model_name or _load_best_model_name()
        self.logs = []

    # --------------------------------------------------------
    # PREDICT ONE CLIENT
    # --------------------------------------------------------
    def predict_client(self, client_id: int, horizon: str = "month") -> dict:
        """
        horizon: "month" (prochain mois) ou "year" (12 prochains mois cumulés)
        """
        pkg = _load_model(self.model_name)
        model = pkg["model"]
        preprocessor = pkg["preprocessor"]
        features = pkg.get("features", [])
        model_metrics = pkg.get("metrics", {})

        client_df = _load_client_data(client_id)

        if horizon == "month":
            pred_row = _build_prediction_row(client_df, features)
            X_prep = preprocessor.transform(pred_row[features])
            predicted = float(np.clip(model.predict(X_prep)[0], 0, None))
            category = _classify(predicted)
            result = {
                "client_id": client_id,
                "horizon": "month",
                "predicted_consumption": round(predicted, 2),
                "category": category,
                "model_used": self.model_name,
                "model_metrics": model_metrics,
            }

        elif horizon == "year":
            # Simulation rolling sur 12 mois
            df_rolling = client_df.copy()
            yearly_total = 0.0
            monthly_preds = []

            for _ in range(12):
                pred_row = _build_prediction_row(df_rolling, features)
                X_prep = preprocessor.transform(pred_row[features])
                m_pred = float(np.clip(model.predict(X_prep)[0], 0, None))
                monthly_preds.append(round(m_pred, 2))
                yearly_total += m_pred

                # Ajouter la prédiction à l'historique rolling
                new_row = pred_row.copy()
                new_row["consommation"] = m_pred
                new_row["date_ancien"] = df_rolling["date_ancien"].iloc[-1] + pd.DateOffset(months=1)
                df_rolling = pd.concat([df_rolling, new_row], ignore_index=True)

            category = _classify(yearly_total / 12)
            result = {
                "client_id": client_id,
                "horizon": "year",
                "predicted_consumption": round(yearly_total, 2),
                "monthly_breakdown": monthly_preds,
                "category": category,
                "model_used": self.model_name,
                "model_metrics": model_metrics,
            }
        else:
            raise ValueError(f"Horizon invalide: {horizon}. Utiliser 'month' ou 'year'.")

        self.logs.append(f"Prediction done: client={client_id} horizon={horizon}")
        return result

    # --------------------------------------------------------
    # BATCH PREDICTIONS (tous les clients)
    # --------------------------------------------------------
    def predict_all_clients(self, horizon: str = "month") -> list:
        """Prédit pour tous les clients présents dans le dataset."""
        if not os.path.exists(DATASET_PATH):
            raise FileNotFoundError(f"Dataset introuvable: {DATASET_PATH}")

        df = pd.read_csv(DATASET_PATH, low_memory=False)
        client_ids = df["client_id"].unique().tolist()

        results = []
        errors = []
        for cid in client_ids:
            try:
                pred = self.predict_client(int(cid), horizon)
                results.append(pred)
            except Exception as e:
                errors.append({"client_id": int(cid), "error": str(e)})

        self.logs.append(f"Batch prediction: {len(results)} OK, {len(errors)} erreurs")
        return results

    # --------------------------------------------------------
    # QUARTIER PREDICTION (agrégation par quartier)
    # --------------------------------------------------------
    def predict_quartier(self, client_ids: list, horizon: str = "month") -> dict:
        """Agrège les prédictions pour une liste de clients (quartier)."""
        preds = []
        for cid in client_ids:
            try:
                p = self.predict_client(int(cid), horizon)
                preds.append(p["predicted_consumption"])
            except Exception:
                continue

        if not preds:
            return {"total": 0, "average": 0, "category": "unknown", "count": 0}

        total = sum(preds)
        avg = total / len(preds)
        return {
            "total": round(total, 2),
            "average": round(avg, 2),
            "category": _classify(avg),
            "count": len(preds),
        }