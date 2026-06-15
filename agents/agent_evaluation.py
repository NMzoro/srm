"""
agents/agent_evaluation.py
Évaluation des modèles ML.
"""
import os
import json
import numpy as np
import pandas as pd
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score


class EvaluationAgent:

    def __init__(self, output_dir: str = "evaluation_reports"):
        self.output_dir = output_dir
        os.makedirs(self.output_dir, exist_ok=True)
        self.logs = []

    def evaluate(self, model_name: str, y_true, y_pred) -> dict:
        y_true = np.array(y_true, dtype=float)
        y_pred = np.array(y_pred, dtype=float)
        metrics = {
            "RMSE":  self.rmse(y_true, y_pred),
            "MAE":   self.mae(y_true, y_pred),
            "R2":    self.r2(y_true, y_pred),
            "MAPE":  self.mape(y_true, y_pred),
            "SMAPE": self.smape(y_true, y_pred),
        }
        self.logs.append(f"{model_name} evaluated")
        self._save_metrics(model_name, metrics)
        return metrics

    def rmse(self, y_true, y_pred) -> float:
        return float(np.sqrt(mean_squared_error(y_true, y_pred)))

    def mae(self, y_true, y_pred) -> float:
        return float(mean_absolute_error(y_true, y_pred))

    def r2(self, y_true, y_pred) -> float:
        return float(r2_score(y_true, y_pred))

    def mape(self, y_true, y_pred) -> float:
        eps = 1e-10
        safe = np.where(y_true == 0, eps, y_true)
        return float(np.mean(np.abs((y_true - y_pred) / safe)) * 100)

    def smape(self, y_true, y_pred) -> float:
        denom = (np.abs(y_true) + np.abs(y_pred)) / 2
        denom = np.where(denom == 0, 1e-10, denom)
        return float(np.mean(np.abs(y_true - y_pred) / denom) * 100)

    def _save_metrics(self, model_name: str, metrics: dict):
        path = os.path.join(self.output_dir, f"{model_name}_metrics.json")
        with open(path, "w", encoding="utf-8") as f:
            json.dump(metrics, f, indent=4)
        self.logs.append(f"Metrics saved: {path}")

    def compare_models(self, models_metrics: list) -> pd.DataFrame:
        df = pd.DataFrame(models_metrics)
        path = os.path.join(self.output_dir, "models_comparison.csv")
        df.to_csv(path, index=False, encoding="utf-8-sig")
        self.logs.append(f"Comparison saved: {path}")
        return df