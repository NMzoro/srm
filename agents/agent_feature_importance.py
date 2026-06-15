"""
agents/agent_feature_importance.py
Importance des features via SHAP + importances natives des modèles.
"""
import os
import json
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from xgboost import XGBRegressor
from lightgbm import LGBMRegressor
from sklearn.ensemble import RandomForestRegressor


class FeatureImportanceAgent:

    def __init__(self, output_dir: str = "feature_importance_reports"):
        self.output_dir = output_dir
        os.makedirs(self.output_dir, exist_ok=True)
        self.logs = []

    def run(self, model, X_train: pd.DataFrame, X_sample: pd.DataFrame, model_name: str) -> dict:
        importance_dict = self._native_importance(model, X_train, model_name)
        self._shap_analysis(model, X_sample, model_name)
        return importance_dict

    # ─── Native feature importance ─────────────────────
    def _native_importance(self, model, X_train: pd.DataFrame, model_name: str) -> dict:
        try:
            if hasattr(model, "feature_importances_"):
                importances = model.feature_importances_
            elif hasattr(model, "coef_"):
                importances = np.abs(model.coef_)
            else:
                self.logs.append(f"{model_name}: pas d'importance native disponible")
                return {}

            df = pd.DataFrame({
                "feature": X_train.columns.tolist(),
                "importance": importances,
            }).sort_values("importance", ascending=False)

            # Plot
            plt.figure(figsize=(12, 6))
            plt.barh(df["feature"].head(20)[::-1], df["importance"].head(20)[::-1])
            plt.title(f"Top 20 Features — {model_name}")
            plt.tight_layout()
            plot_path = os.path.join(self.output_dir, f"{model_name}_feature_importance.png")
            plt.savefig(plot_path, dpi=100)
            plt.close()

            # CSV
            csv_path = os.path.join(self.output_dir, f"{model_name}_feature_importance.csv")
            df.to_csv(csv_path, index=False, encoding="utf-8-sig")

            # JSON (top 20)
            top = df.head(20)[["feature", "importance"]].to_dict("records")
            json_path = os.path.join(self.output_dir, f"{model_name}_top_features.json")
            with open(json_path, "w", encoding="utf-8") as f:
                json.dump(top, f, indent=4)

            self.logs.append(f"Native importance saved: {csv_path}")
            return {"features": top, "plot": plot_path}

        except Exception as e:
            self.logs.append(f"Native importance error [{model_name}]: {e}")
            return {}

    # ─── SHAP analysis ─────────────────────────────────
    def _shap_analysis(self, model, X_sample: pd.DataFrame, model_name: str):
        try:
            import shap

            if isinstance(model, (XGBRegressor, LGBMRegressor)):
                explainer = shap.TreeExplainer(model)
            elif isinstance(model, RandomForestRegressor):
                explainer = shap.TreeExplainer(model)
            else:
                explainer = shap.LinearExplainer(model, X_sample)

            shap_values = explainer(X_sample)

            # Summary plot
            summary_path = os.path.join(self.output_dir, f"{model_name}_shap_summary.png")
            plt.figure()
            shap.summary_plot(shap_values, X_sample, show=False)
            plt.tight_layout()
            plt.savefig(summary_path, dpi=100, bbox_inches="tight")
            plt.close()

            # Beeswarm
            beeswarm_path = os.path.join(self.output_dir, f"{model_name}_shap_beeswarm.png")
            plt.figure()
            shap.plots.beeswarm(shap_values, show=False)
            plt.tight_layout()
            plt.savefig(beeswarm_path, dpi=100, bbox_inches="tight")
            plt.close()

            # Save SHAP values CSV
            shap_df = pd.DataFrame(shap_values.values, columns=X_sample.columns)
            shap_csv = os.path.join(self.output_dir, f"{model_name}_shap_values.csv")
            shap_df.to_csv(shap_csv, index=False, encoding="utf-8-sig")

            # Mean |SHAP| per feature → JSON
            mean_shap = shap_df.abs().mean().sort_values(ascending=False).head(20)
            shap_json = mean_shap.reset_index().rename(columns={"index": "feature", 0: "mean_abs_shap"})
            shap_json_path = os.path.join(self.output_dir, f"{model_name}_shap_top.json")
            shap_json.to_json(shap_json_path, orient="records", indent=4)

            self.logs.append(f"SHAP saved: {shap_csv}")

        except Exception as e:
            self.logs.append(f"SHAP error [{model_name}]: {e}")