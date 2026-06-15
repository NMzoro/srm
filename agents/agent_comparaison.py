"""
agents/agent_comparaison.py
Comparaison des modèles et sélection du meilleur.
"""
import os
import json
import time
import numpy as np
import pandas as pd
import joblib

from sklearn.metrics import mean_squared_error, mean_absolute_error, r2_score


class ModelComparisonAgent:

    def __init__(self, output_dir: str = "model_comparison_reports", models_dir: str = "models_store"):
        self.output_dir = output_dir
        self.models_dir = models_dir
        os.makedirs(self.output_dir, exist_ok=True)
        self.logs = []

    # =====================================================
    # BUILD FROM REAL EVALUATION  ← FIX: suppression des données hardcodées
    # =====================================================
    def build_from_eval(self, test_df: pd.DataFrame, target_col: str = "consommation") -> pd.DataFrame:
        """
        Évalue tous les modèles disponibles sur test_df et crée la table de comparaison.
        Plus de données hardcodées : tout vient des modèles réels.
        """
        from agents.agent_evaluation import EvaluationAgent
        eval_agent = EvaluationAgent()

        # Charger le preprocessor
        prep_path = os.path.join(self.models_dir, "preprocessor.pkl")
        if not os.path.exists(prep_path):
            raise FileNotFoundError(f"Preprocessor non trouvé: {prep_path}")
        prep_pkg = joblib.load(prep_path)
        preprocessor = prep_pkg["preprocessor"]
        features = prep_pkg["features"]

        DROP_COLS = [target_col, "date_ancien", "date_nouveau", "date", "client_nom", "adresse"]
        feat_cols = [c for c in features if c in test_df.columns]
        X_test = test_df[feat_cols]
        y_test = test_df[target_col].values
        X_test_prep = preprocessor.transform(X_test)

        model_files = ["ridge", "random_forest", "xgboost", "lightgbm"]
        rows = []

        for name in model_files:
            path = os.path.join(self.models_dir, f"{name}.pkl")
            if not os.path.exists(path):
                continue
            pkg = joblib.load(path)
            model = pkg["model"]

            t0 = time.time()
            preds = model.predict(X_test_prep)
            inference_ms = round((time.time() - t0) * 1000, 1)

            metrics = eval_agent.evaluate(name, y_test, preds)
            saved_metrics = pkg.get("metrics", {})

            rows.append({
                "Modele":         name,
                "RMSE_val":       saved_metrics.get("RMSE",  None),
                "MAE_val":        saved_metrics.get("MAE",   None),
                "R2_val":         saved_metrics.get("R2",    None),
                "RMSE_test":      metrics["RMSE"],
                "MAE_test":       metrics["MAE"],
                "R2_test":        metrics["R2"],
                "MAPE_test":      metrics["MAPE"],
                "SMAPE_test":     metrics["SMAPE"],
                "Inference_ms":   inference_ms,
            })

        return self.create_comparison_table(rows)

    # =====================================================
    # CREATE COMPARISON TABLE
    # =====================================================
    def create_comparison_table(self, models_results: list) -> pd.DataFrame:
        if not models_results:
            return pd.DataFrame()

        df = pd.DataFrame(models_results)
        df = df.sort_values(by=["RMSE_test", "MAPE_test", "Inference_ms"],
                            ascending=[True, True, True])
        df["Statut"] = df.apply(self._evaluate_status, axis=1)

        best_model = df.iloc[0]["Modele"]

        csv_path = os.path.join(self.output_dir, "models_comparison.csv")
        df.to_csv(csv_path, index=False, encoding="utf-8-sig")

        json_path = os.path.join(self.output_dir, "best_model.json")
        with open(json_path, "w", encoding="utf-8") as f:
            json.dump({"best_model": best_model}, f, indent=4)

        self.logs.append(f"Comparison saved: {csv_path}")
        self.logs.append(f"Best model: {best_model}")
        return df

    def _evaluate_status(self, row) -> str:
        mape = row.get("MAPE_test", 999)
        inf_ms = row.get("Inference_ms", 999)
        if mape is None:
            return "Unknown"
        if mape < 10 and inf_ms < 500:
            return "Production Ready"
        if mape < 15:
            return "Acceptable"
        return "Needs Improvement"