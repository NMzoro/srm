"""
backend/routers/ai.py
Routes IA :
  GET  /ai/status
  GET  /ai/models
  POST /ai/predict              body: { client_id, horizon }
  GET  /ai/predictions/batch
  GET  /ai/feature-importance
  GET  /ai/pipeline/history
  POST /ai/pipeline/run         (déclenche le pipeline complet)
"""
import os
import json
import glob
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, HTTPException, BackgroundTasks, Query
from pydantic import BaseModel, Field
import pandas as pd

router = APIRouter(prefix="/ai", tags=["IA / Prédictions"])

MODELS_DIR  = os.getenv("MODELS_DIR",   "models_store")
DATASET_PATH = os.getenv("DATASET_PATH", "dataset/feature_engineered_dataset.csv")
FI_DIR      = "feature_importance_reports"
CMP_DIR     = "model_comparison_reports"


# ─── Pydantic Models ────────────────────────────────────────
class PredictRequest(BaseModel):
    client_id: int = Field(..., description="ID du client")
    horizon:   Literal["month", "year"] = Field("month", description="Horizon de prédiction")


# ─── GET /ai/status ─────────────────────────────────────────
@router.get("/status")
def ai_status():
    """État des modèles ML disponibles."""
    available = []
    for name in ["ridge", "random_forest", "xgboost", "lightgbm"]:
        path = os.path.join(MODELS_DIR, f"{name}.pkl")
        available.append({
            "model": name,
            "available": os.path.exists(path),
            "path": path if os.path.exists(path) else None,
        })

    best_model = None
    best_path = os.path.join(CMP_DIR, "best_model.json")
    if os.path.exists(best_path):
        with open(best_path) as f:
            best_model = json.load(f).get("best_model")

    dataset_ok = os.path.exists(DATASET_PATH)
    dataset_rows = None
    if dataset_ok:
        try:
            dataset_rows = pd.read_csv(DATASET_PATH, nrows=1, low_memory=False)
            dataset_rows = sum(1 for _ in open(DATASET_PATH)) - 1
        except Exception:
            pass

    return {
        "status": "ok" if any(m["available"] for m in available) else "no_models",
        "models": available,
        "best_model": best_model,
        "dataset_ready": dataset_ok,
        "dataset_rows": dataset_rows,
        "timestamp": datetime.utcnow().isoformat(),
    }


# ─── GET /ai/models ─────────────────────────────────────────
@router.get("/models")
def get_models_metrics():
    """Métriques de tous les modèles entraînés."""
    results = []
    for name in ["ridge", "random_forest", "xgboost", "lightgbm"]:
        path = os.path.join(MODELS_DIR, f"{name}.pkl")
        if not os.path.exists(path):
            continue
        try:
            import joblib
            pkg = joblib.load(path)
            metrics = pkg.get("metrics", {})
            results.append({"model": name, **metrics})
        except Exception as e:
            results.append({"model": name, "error": str(e)})

    # Comparaison CSV si disponible
    cmp_path = os.path.join(CMP_DIR, "models_comparison.csv")
    if os.path.exists(cmp_path):
        cmp_df = pd.read_csv(cmp_path)
        return cmp_df.where(pd.notna(cmp_df), None).to_dict(orient="records")

    return results


# ─── POST /ai/predict ───────────────────────────────────────
@router.post("/predict")
def predict(body: PredictRequest):
    """Prédiction pour un client donné."""
    try:
        from agents.agent_prediction import PredictionAgent
        agent = PredictionAgent()
        return agent.predict_client(body.client_id, body.horizon)
    except FileNotFoundError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─── GET /ai/predictions/batch ──────────────────────────────
@router.get("/predictions/batch")
def batch_predictions(
    horizon: str = Query("month", pattern="^(month|year)$"),
):
    """Prédictions pour tous les clients (batch)."""
    try:
        from agents.agent_prediction import PredictionAgent
        agent = PredictionAgent()
        results = agent.predict_all_clients(horizon)
        return {"horizon": horizon, "count": len(results), "predictions": results}
    except FileNotFoundError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─── GET /ai/feature-importance ─────────────────────────────
@router.get("/feature-importance")
def feature_importance(model_name: str = Query("lightgbm")):
    """Top features + valeurs SHAP moyennes pour un modèle."""
    # Native importance
    native_path = os.path.join(FI_DIR, f"{model_name}_top_features.json")
    native = []
    if os.path.exists(native_path):
        with open(native_path) as f:
            native = json.load(f)

    # SHAP top
    shap_path = os.path.join(FI_DIR, f"{model_name}_shap_top.json")
    shap_data = []
    if os.path.exists(shap_path):
        with open(shap_path) as f:
            shap_data = json.load(f)

    if not native and not shap_data:
        raise HTTPException(
            status_code=404,
            detail=f"Pas d'importance disponible pour '{model_name}'. Lancez d'abord le pipeline."
        )

    return {
        "model": model_name,
        "native_importance": native,
        "shap_importance": shap_data,
    }


# ─── GET /ai/pipeline/history ───────────────────────────────
@router.get("/pipeline/history")
def pipeline_history():
    """Informations sur la dernière exécution du pipeline."""
    info = {}

    # Dataset principal
    for path, key in [
        (DATASET_PATH,                               "feature_engineered"),
        ("dataset/clean_client_energy_dataset.csv",  "clean"),
        ("dataset/client_energy_dataset.csv",         "raw"),
    ]:
        if os.path.exists(path):
            stat = os.stat(path)
            try:
                rows = sum(1 for _ in open(path)) - 1
            except Exception:
                rows = None
            info[key] = {
                "path":         path,
                "rows":         rows,
                "size_kb":      round(stat.st_size / 1024, 1),
                "last_modified": datetime.fromtimestamp(stat.st_mtime).isoformat(),
            }

    # Modèles
    model_info = {}
    for name in ["ridge", "random_forest", "xgboost", "lightgbm"]:
        p = os.path.join(MODELS_DIR, f"{name}.pkl")
        if os.path.exists(p):
            stat = os.stat(p)
            model_info[name] = {
                "size_kb":      round(stat.st_size / 1024, 1),
                "last_modified": datetime.fromtimestamp(stat.st_mtime).isoformat(),
            }

    return {
        "datasets":   info,
        "models":     model_info,
        "timestamp":  datetime.utcnow().isoformat(),
    }


# ─── POST /ai/pipeline/run ──────────────────────────────────
@router.post("/pipeline/run")
def run_pipeline(background_tasks: BackgroundTasks):
    """
    Lance le pipeline complet en arrière-plan.
    Retourne immédiatement avec un identifiant de tâche.
    """
    task_id = datetime.utcnow().strftime("%Y%m%d_%H%M%S")

    def _run():
        try:
            from agents.agent_data_collection import run_pipeline as collect
            from agents.agent_data_cleaning import DataCleaningAgent
            from agents.agent_feature_engineering import FeatureEngineeringAgent
            from agents.agent_train_test_split import DataSplittingAgent
            from agents.agent_algo import AlgoAgent
            from agents.agent_comparaison import ModelComparisonAgent

            df = collect()
            if df.empty:
                return
            clean_df   = DataCleaningAgent().run(df)
            feature_df = FeatureEngineeringAgent().run(clean_df)
            feature_df.to_csv(DATASET_PATH, index=False, encoding="utf-8-sig")

            splits   = DataSplittingAgent().run(feature_df)
            algo     = AlgoAgent()
            algo.run(splits["train"], splits["validation"])
            ModelComparisonAgent().build_from_eval(splits["test"])
        except Exception as e:
            print(f"[Pipeline] Erreur: {e}")

    background_tasks.add_task(_run)
    return {"task_id": task_id, "status": "started", "message": "Pipeline lancé en arrière-plan"}