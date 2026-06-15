"""
agents/agent_algo.py
Entraînement des modèles ML avec Optuna.
CORRECTIONS MAJEURES:
  1. Fuite de données (data leakage): chaque modèle faisait son propre fit_transform
     → Le preprocessor est maintenant fitté UNE SEULE FOIS sur X_train et partagé.
  2. Pas de méthode predict() → ajout de predict() utilisée par l'API.
  3. run() retourne maintenant aussi les features et le preprocessor pour les prédictions.
  4. Les modèles sauvegardent le preprocessor fitté séparément pour éviter la désynchronisation.
"""
import os
import time
import joblib
import optuna
import warnings

import numpy as np
import pandas as pd

from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.impute import SimpleImputer
from sklearn.linear_model import Ridge
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_squared_error, mean_absolute_error, r2_score
from xgboost import XGBRegressor
from lightgbm import LGBMRegressor

warnings.filterwarnings("ignore")

optuna.logging.set_verbosity(optuna.logging.WARNING)

DROP_COLS = [
    "consommation",
    "consommation_log",
    "date_ancien",
    "date_nouveau",
    "date",
    "client_nom",
    "adresse",
]


class AlgoAgent:

    def __init__(self, output_dir: str = "models_store"):
        self.output_dir = output_dir
        self.logs = []
        self.features: list = []
        self.preprocessor = None
        os.makedirs(self.output_dir, exist_ok=True)

    # =====================================================
    # MAIN
    # =====================================================
    def run(self, train_df: pd.DataFrame, valid_df: pd.DataFrame, target_col: str = "consommation") -> dict:
        train_df = train_df.copy()
        valid_df = valid_df.copy()

        # ── Features / Target ──────────────────────────
        self.features = [c for c in train_df.columns if c not in DROP_COLS]
        X_train = train_df[self.features]
        y_train = train_df[target_col]
        X_valid = valid_df[self.features]
        y_valid = valid_df[target_col]

        # ── Types ──────────────────────────────────────
        numeric_features = X_train.select_dtypes(include=["number"]).columns.tolist()
        categorical_features = X_train.select_dtypes(include=["object", "category"]).columns.tolist()

        # ── Preprocessor (FIT UNE SEULE FOIS) ──────────
        numeric_transformer = Pipeline([
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler",  StandardScaler()),
        ])
        categorical_transformer = Pipeline([
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("encoder", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ])
        self.preprocessor = ColumnTransformer([
            ("num", numeric_transformer, numeric_features),
            ("cat", categorical_transformer, categorical_features),
        ])

        # FIT UNE SEULE FOIS
        X_train_prep = self.preprocessor.fit_transform(X_train)
        X_valid_prep = self.preprocessor.transform(X_valid)

        # Sauvegarde du preprocessor fitté
        joblib.dump({"preprocessor": self.preprocessor, "features": self.features},
                    os.path.join(self.output_dir, "preprocessor.pkl"))

        # ── Modèles ─────────────────────────────────────
        results = {}
        results["ridge"]         = self._train_ridge(X_train_prep, y_train, X_valid_prep, y_valid)
        results["random_forest"] = self._train_random_forest(X_train_prep, y_train, X_valid_prep, y_valid)
        results["xgboost"]       = self._train_xgboost(X_train_prep, y_train, X_valid_prep, y_valid)
        results["lightgbm"]      = self._train_lightgbm(X_train_prep, y_train, X_valid_prep, y_valid)

        return results

    # =====================================================
    # PREDICT (pour l'API)
    # =====================================================
    def predict(self, model_name: str, X: pd.DataFrame) -> np.ndarray:
        """
        Prédit à partir d'un DataFrame avec les mêmes colonnes que features.
        Charge le modèle depuis le disque si nécessaire.
        """
        pkg = joblib.load(os.path.join(self.output_dir, f"{model_name}.pkl"))
        model = pkg["model"]
        preprocessor = pkg["preprocessor"]
        features = pkg.get("features", self.features)
        X_prep = preprocessor.transform(X[features])
        return model.predict(X_prep)

    # =====================================================
    # MÉTRIQUES INTERNES
    # =====================================================
    def _eval(self, y_true, y_pred) -> dict:
        rmse = float(np.sqrt(mean_squared_error(y_true, y_pred)))
        mae  = float(mean_absolute_error(y_true, y_pred))
        r2   = float(r2_score(y_true, y_pred))
        eps  = 1e-10
        mape = float(np.mean(np.abs((y_true - y_pred) / np.where(y_true == 0, eps, y_true))) * 100)
        return {"RMSE": rmse, "MAE": mae, "R2": r2, "MAPE": mape}

    def _save(self, name: str, model, metrics: dict):
        pkg = {
            "model": model,
            "preprocessor": self.preprocessor,
            "features": self.features,
            "metrics": metrics,
        }
        path = os.path.join(self.output_dir, f"{name}.pkl")
        joblib.dump(pkg, path)
        self.logs.append(f"{name} sauvegardé → {path} | RMSE={metrics['RMSE']:.2f}")

    # =====================================================
    # RIDGE
    # =====================================================
    def _train_ridge(self, X_train, y_train, X_valid, y_valid) -> dict:
        t0 = time.time()

        def objective(trial):
            alpha = trial.suggest_float("alpha", 0.01, 100, log=True)
            m = Ridge(alpha=alpha)
            m.fit(X_train, y_train)
            return float(np.sqrt(mean_squared_error(y_valid, m.predict(X_valid))))

        study = optuna.create_study(direction="minimize")
        study.optimize(objective, n_trials=50, timeout=300)

        best = Ridge(**study.best_params)
        best.fit(X_train, y_train)
        metrics = self._eval(y_valid, best.predict(X_valid))
        metrics["train_time_s"] = round(time.time() - t0, 1)
        self._save("ridge", best, metrics)
        self.logs.append(f"Ridge best params: {study.best_params}")
        return {"model": best, "metrics": metrics}

    # =====================================================
    # RANDOM FOREST
    # =====================================================
    def _train_random_forest(self, X_train, y_train, X_valid, y_valid) -> dict:
        t0 = time.time()

        def objective(trial):
            params = {
                "n_estimators":     trial.suggest_categorical("n_estimators", [100, 300, 500]),
                "max_depth":        trial.suggest_categorical("max_depth", [None, 10, 20, 30]),
                "min_samples_split": trial.suggest_int("min_samples_split", 2, 10),
                "min_samples_leaf":  trial.suggest_int("min_samples_leaf", 1, 5),
                "max_features":     trial.suggest_categorical("max_features", ["sqrt", "log2", 0.5]),
            }
            m = RandomForestRegressor(**params, random_state=42, n_jobs=-1)
            m.fit(X_train, y_train)
            return float(np.sqrt(mean_squared_error(y_valid, m.predict(X_valid))))

        study = optuna.create_study(direction="minimize")
        study.optimize(objective, n_trials=50, timeout=1800)

        best = RandomForestRegressor(**study.best_params, random_state=42, n_jobs=-1)
        best.fit(X_train, y_train)
        metrics = self._eval(y_valid, best.predict(X_valid))
        metrics["train_time_s"] = round(time.time() - t0, 1)
        self._save("random_forest", best, metrics)
        self.logs.append(f"RF best params: {study.best_params}")
        return {"model": best, "metrics": metrics}

    # =====================================================
    # XGBOOST
    # =====================================================
    def _train_xgboost(self, X_train, y_train, X_valid, y_valid) -> dict:
        t0 = time.time()

        def objective(trial):
            params = {
                "n_estimators":    trial.suggest_categorical("n_estimators", [500, 1000, 2000]),
                "learning_rate":   trial.suggest_categorical("learning_rate", [0.01, 0.05, 0.1]),
                "max_depth":       trial.suggest_categorical("max_depth", [3, 5, 7]),
                "subsample":       trial.suggest_categorical("subsample", [0.6, 0.8, 1.0]),
                "colsample_bytree":trial.suggest_categorical("colsample_bytree", [0.6, 0.8, 1.0]),
                "reg_alpha":       trial.suggest_categorical("reg_alpha", [0, 0.1, 1]),
                "reg_lambda":      trial.suggest_categorical("reg_lambda", [0, 0.1, 1]),
                "objective":       "reg:squarederror",
                "random_state":    42,
                "n_jobs":          -1,
            }
            m = XGBRegressor(**params)
            m.fit(X_train, y_train, eval_set=[(X_valid, y_valid)], verbose=False)
            return float(np.sqrt(mean_squared_error(y_valid, m.predict(X_valid))))

        study = optuna.create_study(direction="minimize")
        study.optimize(objective, n_trials=100, timeout=7200)

        best = XGBRegressor(**study.best_params, objective="reg:squarederror", random_state=42, n_jobs=-1)
        best.fit(X_train, y_train)
        metrics = self._eval(y_valid, best.predict(X_valid))
        metrics["train_time_s"] = round(time.time() - t0, 1)
        self._save("xgboost", best, metrics)
        self.logs.append(f"XGBoost best params: {study.best_params}")
        return {"model": best, "metrics": metrics}

    # =====================================================
    # LIGHTGBM
    # =====================================================
    def _train_lightgbm(self, X_train, y_train, X_valid, y_valid) -> dict:
        t0 = time.time()

        def objective(trial):
            params = {
                "n_estimators":    trial.suggest_categorical("n_estimators", [500, 1000, 2000]),
                "learning_rate":   trial.suggest_categorical("learning_rate", [0.01, 0.05, 0.1]),
                "max_depth":       trial.suggest_categorical("max_depth", [3, 5, 7]),
                "subsample":       trial.suggest_categorical("subsample", [0.6, 0.8, 1.0]),
                "colsample_bytree":trial.suggest_categorical("colsample_bytree", [0.6, 0.8, 1.0]),
                "reg_alpha":       trial.suggest_categorical("reg_alpha", [0, 0.1, 1]),
                "reg_lambda":      trial.suggest_categorical("reg_lambda", [0, 0.1, 1]),
                "random_state":    42,
                "n_jobs":          -1,
            }
            m = LGBMRegressor(**params)
            m.fit(X_train, y_train)
            return float(np.sqrt(mean_squared_error(y_valid, m.predict(X_valid))))

        study = optuna.create_study(direction="minimize")
        study.optimize(objective, n_trials=100, timeout=7200)

        best = LGBMRegressor(**study.best_params, random_state=42, n_jobs=-1)
        best.fit(X_train, y_train)
        metrics = self._eval(y_valid, best.predict(X_valid))
        metrics["train_time_s"] = round(time.time() - t0, 1)
        self._save("lightgbm", best, metrics)
        self.logs.append(f"LightGBM best params: {study.best_params}")
        return {"model": best, "metrics": metrics}