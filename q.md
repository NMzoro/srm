data_agent : 
"""
Agent 1 — DataAgent
Responsabilité : Chargement, nettoyage et validation de data.csv
Colonnes attendues : udi, product_id, type, air_temperature, process_temperature,
                     rotational_speed, torque, tool_wear, machine_failure,
                     twf, hdf, pwf, osf, rnf
"""

import pandas as pd
import numpy as np
from pathlib import Path
import logging
import json

logging.basicConfig(level=logging.INFO, format="[DataAgent] %(levelname)s: %(message)s")
logger = logging.getLogger("DataAgent")

EXPECTED_COLUMNS = [
    "udi", "product_id", "type",
    "air_temperature", "process_temperature",
    "rotational_speed", "torque", "tool_wear",
    "machine_failure", "twf", "hdf", "pwf", "osf", "rnf",
]

NUMERIC_FEATURES = [
    "air_temperature", "process_temperature",
    "rotational_speed", "torque", "tool_wear",
]


class DataAgent:
    def __init__(self, csv_path: str = "data/data.csv"):
        self.csv_path = csv_path
        self.df: pd.DataFrame | None = None
        self.report: dict = {}

    # ------------------------------------------------------------------
    # 1. Chargement
    # ------------------------------------------------------------------
    def load(self) -> pd.DataFrame:
        path = Path(self.csv_path)
        if not path.exists():
            raise FileNotFoundError(
                f"❌ Fichier introuvable : {self.csv_path}\n"
                f"   Placez votre fichier dans : {path.resolve()}"
            )

        self.df = pd.read_csv(self.csv_path)

        # Normaliser les noms de colonnes (minuscules, espaces → _)
        self.df.columns = (
            self.df.columns.str.strip()
                           .str.lower()
                           .str.replace(" ", "_")
                           .str.replace("[^a-z0-9_]", "", regex=True)
        )

        # Vérification des colonnes obligatoires
        missing_cols = [c for c in EXPECTED_COLUMNS if c not in self.df.columns]
        if missing_cols:
            raise ValueError(f"Colonnes manquantes dans data.csv : {missing_cols}")

        logger.info(f"✅ data.csv chargé — {self.df.shape[0]} lignes × {self.df.shape[1]} colonnes")
        logger.info(f"   Taux de panne : {self.df['machine_failure'].mean()*100:.2f}%")
        return self.df

    # ------------------------------------------------------------------
    # 2. Nettoyage
    # ------------------------------------------------------------------
    def clean(self) -> pd.DataFrame:
        if self.df is None:
            raise RuntimeError("Appelez load() d'abord.")

        initial_rows = len(self.df)
        logger.info(f"Nettoyage — {initial_rows} lignes initiales")

        # Valeurs manquantes
        n_missing = self.df.isnull().sum().sum()
        if n_missing > 0:
            logger.info(f"  Valeurs manquantes : {n_missing} → imputation par médiane/mode")
            for col in NUMERIC_FEATURES:
                if col in self.df.columns:
                    self.df[col] = self.df[col].fillna(self.df[col].median())
            for col in ["type", "product_id"]:
                if col in self.df.columns:
                    self.df[col] = self.df[col].fillna(self.df[col].mode()[0])

        # Doublons (hors udi)
        n_dup = self.df.duplicated(
            subset=[c for c in self.df.columns if c != "udi"]
        ).sum()
        if n_dup > 0:
            self.df = self.df.drop_duplicates(
                subset=[c for c in self.df.columns if c != "udi"]
            )
            logger.info(f"  Doublons supprimés : {n_dup}")

        # Valeurs aberrantes (clip IQR 1%-99%)
        n_clipped = 0
        for col in NUMERIC_FEATURES:
            q01 = self.df[col].quantile(0.01)
            q99 = self.df[col].quantile(0.99)
            before = ((self.df[col] < q01) | (self.df[col] > q99)).sum()
            self.df[col] = self.df[col].clip(lower=q01, upper=q99)
            n_clipped += int(before)
        logger.info(f"  Valeurs aberrantes clampées : {n_clipped}")

        # Types corrects
        for col in ["machine_failure", "twf", "hdf", "pwf", "osf", "rnf"]:
            self.df[col] = self.df[col].astype(int)
        for col in NUMERIC_FEATURES:
            self.df[col] = self.df[col].astype(float)

        final_rows = len(self.df)
        logger.info(f"✅ Nettoyage terminé — {final_rows} lignes conservées "
                    f"({initial_rows - final_rows} supprimées)")

        self.report = {
            "initial_rows": initial_rows,
            "final_rows": final_rows,
            "missing_imputed": int(n_missing),
            "duplicates_removed": int(n_dup),
            "outliers_clipped": n_clipped,
            "failure_rate": float(round(self.df["machine_failure"].mean(), 4)),
            "failure_types": {
                col: int(self.df[col].sum())
                for col in ["twf", "hdf", "pwf", "osf", "rnf"]
                if col in self.df.columns
            },
        }
        return self.df

    # ------------------------------------------------------------------
    # 3. Statistiques descriptives
    # ------------------------------------------------------------------
    def describe(self) -> dict:
        if self.df is None:
            raise RuntimeError("Appelez load() d'abord.")
        return {
            "shape": list(self.df.shape),
            "failure_rate": float(self.df["machine_failure"].mean()),
            "failure_types": self.report.get("failure_types", {}),
            "numeric_stats": {
                col: {
                    "mean": round(float(self.df[col].mean()), 2),
                    "std":  round(float(self.df[col].std()), 2),
                    "min":  round(float(self.df[col].min()), 2),
                    "max":  round(float(self.df[col].max()), 2),
                }
                for col in NUMERIC_FEATURES if col in self.df.columns
            },
        }

    # ------------------------------------------------------------------
    # 4. Sauvegarde du dataset nettoyé
    # ------------------------------------------------------------------
    def save_cleaned(self, path: str = "data/data_cleaned.csv") -> None:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        self.df.to_csv(path, index=False)
        logger.info(f"Dataset nettoyé sauvegardé → {path}")


# -----------------------------------------------------------------------
# Exécution autonome
# -----------------------------------------------------------------------
if __name__ == "__main__":
    agent = DataAgent("data/data.csv")
    df = agent.load()
    df = agent.clean()
    stats = agent.describe()
    agent.save_cleaned()
    print(json.dumps({k: v for k, v in stats.items() if k != "numeric_stats"}, indent=2))


feature_engineering :

"""
Agent 2 — FeatureAgent
Responsabilité : Feature engineering, encodage, normalisation, sélection de variables.
Travaille sur les données réelles issues de data.csv
"""

import pandas as pd
import numpy as np
from sklearn.preprocessing import StandardScaler, LabelEncoder
from sklearn.feature_selection import mutual_info_classif
from pathlib import Path
import pickle
import logging

logging.basicConfig(level=logging.INFO, format="[FeatureAgent] %(levelname)s: %(message)s")
logger = logging.getLogger("FeatureAgent")

TARGET = "machine_failure"
DROP_COLS = {"udi", "product_id", TARGET, "twf", "hdf", "pwf", "osf", "rnf"}


class FeatureAgent:
    def __init__(self):
        self.scaler = StandardScaler()
        self.le_type = LabelEncoder()
        self.selected_features: list[str] = []
        self._fitted = False

    # ------------------------------------------------------------------
    # 1. Création de features dérivées
    # ------------------------------------------------------------------
    def create_features(self, df: pd.DataFrame) -> pd.DataFrame:
        logger.info("Création des features dérivées…")
        df = df.copy()

        # Encodage type produit
        if "type" in df.columns:
            if self._fitted:
                df["type_encoded"] = self.le_type.transform(
                    df["type"].map(lambda x: x if x in self.le_type.classes_ else self.le_type.classes_[0])
                )
            else:
                df["type_encoded"] = self.le_type.fit_transform(df["type"])

        # ── Thermique ──
        df["temp_diff"]        = df["process_temperature"] - df["air_temperature"]
        df["temp_ratio"]       = df["process_temperature"] / (df["air_temperature"] + 1e-6)
        df["overheating_risk"] = (df["temp_diff"] < 8.6).astype(int)

        # ── Mécanique ──
        df["power"]            = df["torque"] * df["rotational_speed"] * (2 * np.pi / 60)
        df["mechanical_stress"]= df["torque"] * df["tool_wear"]
        df["speed_torque"]     = df["rotational_speed"] / (df["torque"] + 1e-6)
        df["overstrain_risk"]  = ((df["tool_wear"] > 180) & (df["torque"] > 62)).astype(int)

        # ── Usure ──
        df["tool_wear_pct"]    = df["tool_wear"] / 250.0
        df["wear_critical"]    = (df["tool_wear"] > 200).astype(int)

        # ── Puissance ──
        df["power_low_risk"]   = (df["power"] < 3500).astype(int)
        df["power_high_risk"]  = (df["power"] > 9000).astype(int)

        # ── Score composite ──
        df["risk_score"] = (
            df["overheating_risk"] * 0.30 +
            df["overstrain_risk"]  * 0.25 +
            df["wear_critical"]    * 0.25 +
            df["power_low_risk"]   * 0.10 +
            df["power_high_risk"]  * 0.10
        )

        # ── Interactions ──
        df["temp_x_wear"]      = df["temp_diff"] * df["tool_wear_pct"]
        df["speed_x_torque"]   = df["rotational_speed"] * df["torque"]
        df["wear_x_temp"]      = df["tool_wear_pct"] * df["process_temperature"]

        logger.info(f"  {df.shape[1]} colonnes après feature engineering")
        return df

    # ------------------------------------------------------------------
    # 2. Normalisation
    # ------------------------------------------------------------------
    def _get_numeric_cols(self, df: pd.DataFrame) -> list[str]:
        return [
            c for c in df.columns
            if df[c].dtype in [np.float64, np.float32, np.int64, np.int32]
            and c not in DROP_COLS
        ]

    def scale(self, df: pd.DataFrame, fit: bool = True) -> pd.DataFrame:
        df = df.copy()
        num_cols = self._get_numeric_cols(df)
        if fit:
            df[num_cols] = self.scaler.fit_transform(df[num_cols])
        else:
            df[num_cols] = self.scaler.transform(df[num_cols])
        logger.info(f"  {len(num_cols)} features normalisées (fit={fit})")
        return df

    # ------------------------------------------------------------------
    # 3. Sélection par mutual information
    # ------------------------------------------------------------------
    def select_features(self, df: pd.DataFrame, k: int = 15) -> tuple[pd.DataFrame, list[str]]:
        candidate_cols = [c for c in df.columns if c not in DROP_COLS and c != "type"]
        X = df[candidate_cols]
        y = df[TARGET]

        scores = mutual_info_classif(X, y, random_state=42)
        ranking = pd.Series(scores, index=candidate_cols).sort_values(ascending=False)

        self.selected_features = ranking.head(k).index.tolist()
        logger.info(f"  Top {k} features sélectionnées par mutual information")
        for feat, sc in ranking.head(k).items():
            logger.info(f"    {feat:30s} score={sc:.4f}")

        return df[self.selected_features + [TARGET]], self.selected_features

    # ------------------------------------------------------------------
    # 4. Pipeline complet
    # ------------------------------------------------------------------
    def fit_transform(self, df: pd.DataFrame, k: int = 15) -> tuple[pd.DataFrame, list[str]]:
        self._fitted = False
        df = self.create_features(df)
        self._fitted = True
        df = self.scale(df, fit=True)
        df, feats = self.select_features(df, k=k)
        return df, feats

    def transform(self, df: pd.DataFrame) -> pd.DataFrame:
        """Transforme de nouvelles données (sans re-fit)."""
        df = self.create_features(df)
        df = self.scale(df, fit=False)
        # Ajouter colonnes manquantes avec 0
        for col in self.selected_features:
            if col not in df.columns:
                df[col] = 0.0
        return df[self.selected_features]

    # ------------------------------------------------------------------
    # 5. Persistance
    # ------------------------------------------------------------------
    def save(self, path: str = "models/feature_agent.pkl") -> None:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        with open(path, "wb") as f:
            pickle.dump({
                "scaler": self.scaler,
                "le_type": self.le_type,
                "selected_features": self.selected_features,
            }, f)
        logger.info(f"FeatureAgent sauvegardé → {path}")

    def load(self, path: str = "models/feature_agent.pkl") -> None:
        with open(path, "rb") as f:
            d = pickle.load(f)
        self.scaler          = d["scaler"]
        self.le_type         = d["le_type"]
        self.selected_features = d["selected_features"]
        self._fitted = True
        logger.info(f"FeatureAgent chargé depuis {path}")


# -----------------------------------------------------------------------
if __name__ == "__main__":
    import sys; sys.path.insert(0, ".")
    from agents.data_agent import DataAgent

    da = DataAgent("data/data.csv")
    df = da.load(); df = da.clean()

    fa = FeatureAgent()
    df_feat, feats = fa.fit_transform(df)
    fa.save()
    df_feat.to_csv("data/features.csv", index=False)
    print(f"\n✅ {len(feats)} features prêtes pour l'entraînement")



training_agent : 

"""
Agent 3 — TrainingAgent
Responsabilité : Entraînement, évaluation, comparaison et sauvegarde des modèles ML.
"""

import numpy as np
import pandas as pd
import pickle, json, logging
from pathlib import Path
from dataclasses import dataclass, field, asdict

from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    precision_recall_fscore_support, roc_auc_score,
    accuracy_score, confusion_matrix,
)

logging.basicConfig(level=logging.INFO, format="[TrainingAgent] %(levelname)s: %(message)s")
logger = logging.getLogger("TrainingAgent")

TARGET = "machine_failure"


@dataclass
class ModelResult:
    name: str
    accuracy: float
    precision: float
    recall: float
    f1: float
    roc_auc: float
    cv_mean: float
    cv_std: float
    confusion_matrix: list = field(default_factory=list)


class TrainingAgent:
    MODELS = {
        "RandomForest": RandomForestClassifier(
            n_estimators=200, max_depth=10,
            class_weight="balanced", random_state=42, n_jobs=-1,
        ),
        "GradientBoosting": GradientBoostingClassifier(
            n_estimators=150, max_depth=5, learning_rate=0.1, random_state=42,
        ),
        "LogisticRegression": LogisticRegression(
            class_weight="balanced", max_iter=500, random_state=42,
        ),
    }

    def __init__(self, test_size: float = 0.2):
        self.test_size = test_size
        self.results: dict[str, ModelResult] = {}
        self.best_model = None
        self.best_model_name: str = ""
        self.feature_names: list[str] = []
        self.X_train = self.X_test = self.y_train = self.y_test = None

    # ------------------------------------------------------------------
    def split(self, df: pd.DataFrame) -> None:
        feature_cols = [c for c in df.columns if c != TARGET]
        self.feature_names = feature_cols
        X = df[feature_cols].values
        y = df[TARGET].values

        self.X_train, self.X_test, self.y_train, self.y_test = train_test_split(
            X, y, test_size=self.test_size, stratify=y, random_state=42
        )
        logger.info(
            f"Split — Train: {len(self.X_train)} | Test: {len(self.X_test)} | "
            f"Taux panne train: {self.y_train.mean()*100:.1f}%"
        )

    # ------------------------------------------------------------------
    def train_all(self) -> dict[str, ModelResult]:
        if self.X_train is None:
            raise RuntimeError("Appelez split() d'abord.")

        cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

        for name, model in self.MODELS.items():
            logger.info(f"Entraînement {name}…")
            model.fit(self.X_train, self.y_train)

            y_pred  = model.predict(self.X_test)
            y_proba = (
                model.predict_proba(self.X_test)[:, 1]
                if hasattr(model, "predict_proba") else y_pred.astype(float)
            )

            p, r, f1, _ = precision_recall_fscore_support(
                self.y_test, y_pred, average="binary", zero_division=0
            )
            auc = roc_auc_score(self.y_test, y_proba)
            acc = accuracy_score(self.y_test, y_pred)
            cm  = confusion_matrix(self.y_test, y_pred).tolist()

            cv_scores = cross_val_score(
                model, self.X_train, self.y_train, cv=cv, scoring="f1", n_jobs=-1
            )

            self.results[name] = ModelResult(
                name=name,
                accuracy=round(float(acc), 4),
                precision=round(float(p), 4),
                recall=round(float(r), 4),
                f1=round(float(f1), 4),
                roc_auc=round(float(auc), 4),
                cv_mean=round(float(cv_scores.mean()), 4),
                cv_std=round(float(cv_scores.std()), 4),
                confusion_matrix=cm,
            )
            r_ = self.results[name]
            logger.info(
                f"  {name}: F1={r_.f1:.3f} | AUC={r_.roc_auc:.3f} | "
                f"CV={r_.cv_mean:.3f}±{r_.cv_std:.3f}"
            )

        return self.results

    # ------------------------------------------------------------------
    def select_best(self) -> tuple[object, str]:
        self.best_model_name = max(self.results, key=lambda n: self.results[n].cv_mean)
        self.best_model = self.MODELS[self.best_model_name]
        logger.info(
            f"✅ Meilleur modèle : {self.best_model_name} "
            f"(CV F1={self.results[self.best_model_name].cv_mean:.3f})"
        )
        return self.best_model, self.best_model_name

    # ------------------------------------------------------------------
    def feature_importance(self) -> pd.Series | None:
        if not hasattr(self.best_model, "feature_importances_"):
            return None
        imp = pd.Series(
            self.best_model.feature_importances_, index=self.feature_names
        ).sort_values(ascending=False)
        logger.info("Top 5 features importantes :")
        for f, s in imp.head(5).items():
            logger.info(f"  {f}: {s:.4f}")
        return imp

    # ------------------------------------------------------------------
    def save(self,
             model_path:   str = "models/best_model.pkl",
             results_path: str = "models/training_results.json") -> None:
        Path(model_path).parent.mkdir(parents=True, exist_ok=True)
        with open(model_path, "wb") as f:
            pickle.dump({
                "model": self.best_model,
                "model_name": self.best_model_name,
                "feature_names": self.feature_names,
            }, f)
        with open(results_path, "w") as f:
            json.dump({n: asdict(r) for n, r in self.results.items()}, f, indent=2)
        logger.info(f"Modèle → {model_path} | Résultats → {results_path}")

    def load(self, model_path: str = "models/best_model.pkl") -> None:
        with open(model_path, "rb") as f:
            d = pickle.load(f)
        self.best_model      = d["model"]
        self.best_model_name = d["model_name"]
        self.feature_names   = d["feature_names"]
        logger.info(f"Modèle chargé : {self.best_model_name}")


# -----------------------------------------------------------------------
if __name__ == "__main__":
    import sys; sys.path.insert(0, ".")
    from agents.data_agent    import DataAgent
    from agents.feature_agent import FeatureAgent

    da = DataAgent("data/data.csv")
    df = da.load(); df = da.clean()

    fa = FeatureAgent()
    df_feat, _ = fa.fit_transform(df)
    fa.save()

    ta = TrainingAgent()
    ta.split(df_feat)
    ta.train_all()
    ta.select_best()
    ta.feature_importance()
    ta.save()

    print("\n📊 Résultats :")
    for name, r in ta.results.items():
        print(f"  {name:25s} F1={r.f1:.3f}  AUC={r.roc_auc:.3f}  CV={r.cv_mean:.3f}±{r.cv_std:.3f}")


prediction_agent : 

"""
Agent 4 — PredictionAgent
Responsabilité : Prédiction temps-réel, scoring de risque, recommandations.
"""

import numpy as np
import pandas as pd
import pickle, logging
from dataclasses import dataclass
from typing import Optional
from pathlib import Path

logging.basicConfig(level=logging.INFO, format="[PredictionAgent] %(levelname)s: %(message)s")
logger = logging.getLogger("PredictionAgent")


@dataclass
class PredictionResult:
    machine_id: str
    failure_prediction: int        # 0=normal, 1=panne
    failure_probability: float     # [0-1]
    risk_level: str                # LOW / MEDIUM / HIGH / CRITICAL
    rul_estimate: int              # Remaining Useful Life (minutes)
    failure_causes: list[str]
    recommendations: list[str]
    feature_contributions: dict


FAILURE_RULES = {
    "Tool Wear Failure (TWF)":       lambda d: d.get("tool_wear", 0) > 200,
    "Heat Dissipation Failure (HDF)": lambda d: (
        d.get("process_temperature", 310) - d.get("air_temperature", 300)
    ) < 8.6,
    "Power Failure (PWF)":           lambda d: (
        d.get("power", 5000) < 3500 or d.get("power", 5000) > 9000
    ),
    "Overstrain Failure (OSF)":      lambda d: (
        d.get("tool_wear", 0) > 180 and d.get("torque", 40) > 62
    ),
}

RECOMMENDATIONS = {
    "Tool Wear Failure (TWF)":        "🔧 Remplacer l'outil immédiatement (usure > 80%)",
    "Heat Dissipation Failure (HDF)": "🌡️ Vérifier le système de refroidissement — ΔT insuffisant",
    "Power Failure (PWF)":            "⚡ Inspecter l'alimentation et le moteur",
    "Overstrain Failure (OSF)":       "⚙️ Réduire la charge mécanique — couple trop élevé",
}


class PredictionAgent:
    def __init__(self):
        self.model          = None
        self.model_name     = ""
        self.feature_agent  = None
        self.feature_names: list[str] = []

    # ------------------------------------------------------------------
    def load(self,
             model_path:   str = "models/best_model.pkl",
             feature_path: str = "models/feature_agent.pkl") -> None:
        import sys, os
        sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        from agents.feature_agent import FeatureAgent

        with open(model_path, "rb") as f:
            d = pickle.load(f)
        self.model        = d["model"]
        self.model_name   = d["model_name"]
        self.feature_names = d["feature_names"]

        self.feature_agent = FeatureAgent()
        self.feature_agent.load(feature_path)
        logger.info(f"PredictionAgent prêt — modèle : {self.model_name}")

    # ------------------------------------------------------------------
    def predict(self, sensor_data: dict) -> PredictionResult:
        if self.model is None:
            raise RuntimeError("Appelez load() d'abord.")

        df = pd.DataFrame([sensor_data])
        if "type" not in df.columns:
            df["type"] = "M"

        df_feat = self.feature_agent.transform(df)

        # Ajouter colonnes manquantes
        for col in self.feature_names:
            if col not in df_feat.columns:
                df_feat[col] = 0.0

        X = df_feat[self.feature_names].values

        pred  = int(self.model.predict(X)[0])
        proba = float(
            self.model.predict_proba(X)[0, 1]
            if hasattr(self.model, "predict_proba") else pred
        )

        risk  = self._risk_level(proba)
        causes = [n for n, rule in FAILURE_RULES.items() if rule(sensor_data)]
        recs   = [RECOMMENDATIONS[c] for c in causes if c in RECOMMENDATIONS]
        if not recs:
            recs = ["✅ Machine opérationnelle — surveillance standard"] if proba < 0.5 \
                   else ["⚠️ Anomalie détectée — inspecter la machine"]

        rul    = self._rul(sensor_data, proba)
        contrib = self._contributions(df_feat)

        return PredictionResult(
            machine_id          = sensor_data.get("machine_id", "M-000"),
            failure_prediction  = pred,
            failure_probability = round(proba, 4),
            risk_level          = risk,
            rul_estimate        = rul,
            failure_causes      = causes,
            recommendations     = recs,
            feature_contributions = contrib,
        )

    def predict_batch(self, records: list[dict]) -> list[PredictionResult]:
        results = []
        for rec in records:
            try:
                results.append(self.predict(rec))
            except Exception as e:
                logger.error(f"Erreur {rec.get('machine_id','?')}: {e}")
        return results

    # ------------------------------------------------------------------
    def _risk_level(self, p: float) -> str:
        if p < 0.3:   return "LOW"
        elif p < 0.5: return "MEDIUM"
        elif p < 0.7: return "HIGH"
        else:         return "CRITICAL"

    def _rul(self, data: dict, proba: float) -> int:
        wear_remaining = max(0, 250 - data.get("tool_wear", 0))
        return max(0, int(wear_remaining - proba * 50))

    def _contributions(self, df_feat: pd.DataFrame) -> dict:
        if not hasattr(self.model, "feature_importances_"):
            return {}
        imp = self.model.feature_importances_
        c = {
            f: round(float(imp[i] * abs(float(df_feat[f].iloc[0]))), 4)
            for i, f in enumerate(self.feature_names)
            if f in df_feat.columns
        }
        return dict(sorted(c.items(), key=lambda x: x[1], reverse=True)[:5])


# -----------------------------------------------------------------------
if __name__ == "__main__":
    agent = PredictionAgent()
    agent.load()

    tests = [
        {"machine_id": "M-001", "type": "M", "air_temperature": 300.0,
         "process_temperature": 310.5, "rotational_speed": 1550,
         "torque": 38.5, "tool_wear": 80},
        {"machine_id": "M-002", "type": "H", "air_temperature": 305.0,
         "process_temperature": 312.0, "rotational_speed": 1250,
         "torque": 65.0, "tool_wear": 220},
    ]
    for t in tests:
        r = agent.predict(t)
        print(f"\n{r.machine_id}: {'⛔ PANNE' if r.failure_prediction else '✅ OK'} "
              f"({r.failure_probability:.1%}) — {r.risk_level} — RUL={r.rul_estimate}min")
        for rec in r.recommendations:
            print(f"  → {rec}")

train_test : 

"""
train_pipeline.py
-----------------
Script principal : entraîne tous les agents sur data.csv
Usage :  python train_pipeline.py [--csv data/data.csv]
"""

import argparse, sys, json, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from agents.data_agent       import DataAgent
from agents.feature_agent    import FeatureAgent
from agents.training_agent   import TrainingAgent
from agents.anomaly_agent    import AnomalyAgent


def run(csv_path: str = "data/data.csv"):
    t0 = time.time()
    print("=" * 60)
    print("  PIPELINE MAINTENANCE PRÉDICTIVE")
    print("=" * 60)

    # ── 1. Données ──────────────────────────────────────────────────
    print("\n[1/4] DataAgent — Chargement et nettoyage…")
    da = DataAgent(csv_path)
    df = da.load()
    df = da.clean()
    stats = da.describe()
    da.save_cleaned("data/data_cleaned.csv")
    print(f"  ✅ {stats['shape'][0]} lignes — taux de panne : {stats['failure_rate']*100:.2f}%")
    print(f"  Types de pannes : {stats['failure_types']}")

    # ── 2. Features ─────────────────────────────────────────────────
    print("\n[2/4] FeatureAgent — Feature engineering…")
    fa = FeatureAgent()
    df_feat, selected = fa.fit_transform(df, k=15)
    fa.save("models/feature_agent.pkl")
    df_feat.to_csv("data/features.csv", index=False)
    print(f"  ✅ {len(selected)} features sélectionnées")

    # ── 3. Entraînement ─────────────────────────────────────────────
    print("\n[3/4] TrainingAgent — Entraînement des modèles…")
    ta = TrainingAgent(test_size=0.2)
    ta.split(df_feat)
    ta.train_all()
    ta.select_best()
    imp = ta.feature_importance()
    ta.save("models/best_model.pkl", "models/training_results.json")

    print(f"\n  📊 Résultats :")
    for name, r in ta.results.items():
        marker = "→" if name == ta.best_model_name else " "
        print(f"  {marker} {name:25s} F1={r.f1:.3f}  AUC={r.roc_auc:.3f}  CV={r.cv_mean:.3f}±{r.cv_std:.3f}")

    # ── 4. Anomalies ─────────────────────────────────────────────────
    print("\n[4/4] AnomalyAgent — Entraînement Isolation Forest…")
    contamination = min(0.1, max(0.01, stats["failure_rate"]))
    aa = AnomalyAgent(contamination=contamination)
    aa.fit(df)
    aa.save("models/anomaly_agent.pkl")

    # Résumé des anomalies sur l'ensemble
    result_df = aa.detect_batch(df)
    n_anom = result_df["is_anomaly"].sum()
    print(f"  ✅ {n_anom} anomalies détectées ({n_anom/len(df)*100:.1f}%)")

    elapsed = time.time() - t0
    print(f"\n{'='*60}")
    print(f"  ✅ Pipeline terminé en {elapsed:.1f}s")
    print(f"  Modèles sauvegardés dans ./models/")
    print(f"{'='*60}\n")

    return {
        "data_stats": stats,
        "best_model": ta.best_model_name,
        "best_f1": ta.results[ta.best_model_name].f1,
        "best_auc": ta.results[ta.best_model_name].roc_auc,
        "selected_features": selected,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv", default="data/data.csv", help="Chemin vers data.csv")
    args = parser.parse_args()

    summary = run(args.csv)
    print(json.dumps(summary, indent=2))


training_agent : 

"""
Agent 3 — TrainingAgent
Responsabilité : Entraînement, évaluation, comparaison et sauvegarde des modèles ML.
"""

import numpy as np
import pandas as pd
import pickle, json, logging
from pathlib import Path
from dataclasses import dataclass, field, asdict

from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    precision_recall_fscore_support, roc_auc_score,
    accuracy_score, confusion_matrix,
)

logging.basicConfig(level=logging.INFO, format="[TrainingAgent] %(levelname)s: %(message)s")
logger = logging.getLogger("TrainingAgent")

TARGET = "machine_failure"


@dataclass
class ModelResult:
    name: str
    accuracy: float
    precision: float
    recall: float
    f1: float
    roc_auc: float
    cv_mean: float
    cv_std: float
    confusion_matrix: list = field(default_factory=list)


class TrainingAgent:
    MODELS = {
        "RandomForest": RandomForestClassifier(
            n_estimators=200, max_depth=10,
            class_weight="balanced", random_state=42, n_jobs=-1,
        ),
        "GradientBoosting": GradientBoostingClassifier(
            n_estimators=150, max_depth=5, learning_rate=0.1, random_state=42,
        ),
        "LogisticRegression": LogisticRegression(
            class_weight="balanced", max_iter=500, random_state=42,
        ),
    }

    def __init__(self, test_size: float = 0.2):
        self.test_size = test_size
        self.results: dict[str, ModelResult] = {}
        self.best_model = None
        self.best_model_name: str = ""
        self.feature_names: list[str] = []
        self.X_train = self.X_test = self.y_train = self.y_test = None

    # ------------------------------------------------------------------
    def split(self, df: pd.DataFrame) -> None:
        feature_cols = [c for c in df.columns if c != TARGET]
        self.feature_names = feature_cols
        X = df[feature_cols].values
        y = df[TARGET].values

        self.X_train, self.X_test, self.y_train, self.y_test = train_test_split(
            X, y, test_size=self.test_size, stratify=y, random_state=42
        )
        logger.info(
            f"Split — Train: {len(self.X_train)} | Test: {len(self.X_test)} | "
            f"Taux panne train: {self.y_train.mean()*100:.1f}%"
        )

    # ------------------------------------------------------------------
    def train_all(self) -> dict[str, ModelResult]:
        if self.X_train is None:
            raise RuntimeError("Appelez split() d'abord.")

        cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

        for name, model in self.MODELS.items():
            logger.info(f"Entraînement {name}…")
            model.fit(self.X_train, self.y_train)

            y_pred  = model.predict(self.X_test)
            y_proba = (
                model.predict_proba(self.X_test)[:, 1]
                if hasattr(model, "predict_proba") else y_pred.astype(float)
            )

            p, r, f1, _ = precision_recall_fscore_support(
                self.y_test, y_pred, average="binary", zero_division=0
            )
            auc = roc_auc_score(self.y_test, y_proba)
            acc = accuracy_score(self.y_test, y_pred)
            cm  = confusion_matrix(self.y_test, y_pred).tolist()

            cv_scores = cross_val_score(
                model, self.X_train, self.y_train, cv=cv, scoring="f1", n_jobs=-1
            )

            self.results[name] = ModelResult(
                name=name,
                accuracy=round(float(acc), 4),
                precision=round(float(p), 4),
                recall=round(float(r), 4),
                f1=round(float(f1), 4),
                roc_auc=round(float(auc), 4),
                cv_mean=round(float(cv_scores.mean()), 4),
                cv_std=round(float(cv_scores.std()), 4),
                confusion_matrix=cm,
            )
            r_ = self.results[name]
            logger.info(
                f"  {name}: F1={r_.f1:.3f} | AUC={r_.roc_auc:.3f} | "
                f"CV={r_.cv_mean:.3f}±{r_.cv_std:.3f}"
            )

        return self.results

    # ------------------------------------------------------------------
    def select_best(self) -> tuple[object, str]:
        self.best_model_name = max(self.results, key=lambda n: self.results[n].cv_mean)
        self.best_model = self.MODELS[self.best_model_name]
        logger.info(
            f"✅ Meilleur modèle : {self.best_model_name} "
            f"(CV F1={self.results[self.best_model_name].cv_mean:.3f})"
        )
        return self.best_model, self.best_model_name

    # ------------------------------------------------------------------
    def feature_importance(self) -> pd.Series | None:
        if not hasattr(self.best_model, "feature_importances_"):
            return None
        imp = pd.Series(
            self.best_model.feature_importances_, index=self.feature_names
        ).sort_values(ascending=False)
        logger.info("Top 5 features importantes :")
        for f, s in imp.head(5).items():
            logger.info(f"  {f}: {s:.4f}")
        return imp

    # ------------------------------------------------------------------
    def save(self,
             model_path:   str = "models/best_model.pkl",
             results_path: str = "models/training_results.json") -> None:
        Path(model_path).parent.mkdir(parents=True, exist_ok=True)
        with open(model_path, "wb") as f:
            pickle.dump({
                "model": self.best_model,
                "model_name": self.best_model_name,
                "feature_names": self.feature_names,
            }, f)
        with open(results_path, "w") as f:
            json.dump({n: asdict(r) for n, r in self.results.items()}, f, indent=2)
        logger.info(f"Modèle → {model_path} | Résultats → {results_path}")

    def load(self, model_path: str = "models/best_model.pkl") -> None:
        with open(model_path, "rb") as f:
            d = pickle.load(f)
        self.best_model      = d["model"]
        self.best_model_name = d["model_name"]
        self.feature_names   = d["feature_names"]
        logger.info(f"Modèle chargé : {self.best_model_name}")


# -----------------------------------------------------------------------
if __name__ == "__main__":
    import sys; sys.path.insert(0, ".")
    from agents.data_agent    import DataAgent
    from agents.feature_agent import FeatureAgent

    da = DataAgent("data/data.csv")
    df = da.load(); df = da.clean()

    fa = FeatureAgent()
    df_feat, _ = fa.fit_transform(df)
    fa.save()

    ta = TrainingAgent()
    ta.split(df_feat)
    ta.train_all()
    ta.select_best()
    ta.feature_importance()
    ta.save()

    print("\n📊 Résultats :")
    for name, r in ta.results.items():
        print(f"  {name:25s} F1={r.f1:.3f}  AUC={r.roc_auc:.3f}  CV={r.cv_mean:.3f}±{r.cv_std:.3f}")


anomaly_agent : """
Agent 5 — AnomalyAgent
Responsabilité : Détection d'anomalies non-supervisée (Isolation Forest + Z-score).
Complémentaire à la classification — détecte des patterns inattendus.
"""

import numpy as np
import pandas as pd
import pickle, logging
from pathlib import Path
from dataclasses import dataclass

from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

logging.basicConfig(level=logging.INFO, format="[AnomalyAgent] %(levelname)s: %(message)s")
logger = logging.getLogger("AnomalyAgent")

SENSOR_COLS = [
    "air_temperature", "process_temperature",
    "rotational_speed", "torque", "tool_wear",
]


@dataclass
class AnomalyResult:
    machine_id: str
    is_anomaly: bool
    anomaly_score: float        # score brut Isolation Forest (plus négatif = plus anormal)
    zscore_max: float           # z-score max parmi les capteurs
    anomalous_sensors: list[str]  # capteurs déviants (|z| > 3)


class AnomalyAgent:
    def __init__(self, contamination: float = 0.05):
        """
        contamination : fraction estimée d'anomalies dans les données d'entraînement.
        Adapter selon votre dataset réel (taux de panne connu).
        """
        self.contamination = contamination
        self.model  = IsolationForest(
            n_estimators=200,
            contamination=contamination,
            random_state=42,
            n_jobs=-1,
        )
        self.scaler = StandardScaler()
        self._fitted = False

    # ------------------------------------------------------------------
    # 1. Entraînement
    # ------------------------------------------------------------------
    def fit(self, df: pd.DataFrame) -> "AnomalyAgent":
        cols = [c for c in SENSOR_COLS if c in df.columns]
        X = df[cols].values
        X_scaled = self.scaler.fit_transform(X)
        self.model.fit(X_scaled)
        self._sensor_cols = cols
        self._fitted = True
        logger.info(
            f"IsolationForest entraîné sur {len(df)} échantillons "
            f"({int(len(df)*self.contamination)} anomalies estimées)"
        )
        return self

    # ------------------------------------------------------------------
    # 2. Détection batch
    # ------------------------------------------------------------------
    def detect_batch(self, df: pd.DataFrame) -> pd.DataFrame:
        if not self._fitted:
            raise RuntimeError("Appelez fit() d'abord.")

        cols = [c for c in self._sensor_cols if c in df.columns]
        X = df[cols].values
        X_scaled = self.scaler.transform(X)

        scores     = self.model.decision_function(X_scaled)  # plus négatif = + anormal
        predictions = self.model.predict(X_scaled)           # -1=anomalie, 1=normal

        # Z-scores par colonne
        z = np.abs((X - X.mean(axis=0)) / (X.std(axis=0) + 1e-6))

        result = df.copy()
        result["anomaly_score"]   = scores.round(4)
        result["is_anomaly"]      = (predictions == -1).astype(int)
        result["zscore_max"]      = z.max(axis=1).round(3)
        result["anomalous_sensors"] = [
            ",".join([cols[j] for j in range(len(cols)) if z[i, j] > 3])
            for i in range(len(df))
        ]

        n_anom = result["is_anomaly"].sum()
        logger.info(f"Détection batch : {n_anom}/{len(df)} anomalies ({n_anom/len(df)*100:.1f}%)")
        return result

    # ------------------------------------------------------------------
    # 3. Détection unitaire
    # ------------------------------------------------------------------
    def detect(self, sensor_data: dict) -> AnomalyResult:
        if not self._fitted:
            raise RuntimeError("Appelez fit() d'abord.")

        cols = self._sensor_cols
        x = np.array([[sensor_data.get(c, 0) for c in cols]])
        x_scaled = self.scaler.transform(x)

        score = float(self.model.decision_function(x_scaled)[0])
        pred  = int(self.model.predict(x_scaled)[0])  # -1 ou 1

        # Z-score de chaque capteur
        means = self.scaler.mean_
        stds  = np.sqrt(self.scaler.var_) + 1e-6
        z = np.abs((x[0] - means) / stds)
        anomalous = [cols[i] for i in range(len(cols)) if z[i] > 3]

        return AnomalyResult(
            machine_id        = sensor_data.get("machine_id", "M-000"),
            is_anomaly        = pred == -1,
            anomaly_score     = round(score, 4),
            zscore_max        = round(float(z.max()), 3),
            anomalous_sensors = anomalous,
        )

    # ------------------------------------------------------------------
    # 4. Persistance
    # ------------------------------------------------------------------
    def save(self, path: str = "models/anomaly_agent.pkl") -> None:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        with open(path, "wb") as f:
            pickle.dump({
                "model": self.model,
                "scaler": self.scaler,
                "sensor_cols": self._sensor_cols,
                "contamination": self.contamination,
            }, f)
        logger.info(f"AnomalyAgent sauvegardé → {path}")

    def load(self, path: str = "models/anomaly_agent.pkl") -> None:
        with open(path, "rb") as f:
            d = pickle.load(f)
        self.model          = d["model"]
        self.scaler         = d["scaler"]
        self._sensor_cols   = d["sensor_cols"]
        self.contamination  = d["contamination"]
        self._fitted        = True
        logger.info(f"AnomalyAgent chargé depuis {path}")


# -----------------------------------------------------------------------
if __name__ == "__main__":
    import sys; sys.path.insert(0, ".")
    from agents.data_agent import DataAgent

    da = DataAgent("data/data.csv")
    df = da.load(); df = da.clean()

    aa = AnomalyAgent(contamination=0.05)
    aa.fit(df)
    aa.save()

    result_df = aa.detect_batch(df)
    print(f"\nAnomalies détectées : {result_df['is_anomaly'].sum()}")

    # Test unitaire
    test = {"machine_id": "M-999", "air_temperature": 320.0,
            "process_temperature": 340.0, "rotational_speed": 800,
            "torque": 90.0, "tool_wear": 240}
    r = aa.detect(test)
    print(f"Machine {r.machine_id}: anomalie={r.is_anomaly}, score={r.anomaly_score}, "
          f"capteurs suspects={r.anomalous_sensors}")

main.py : 

"""
Backend FastAPI — Maintenance Prédictive
Endpoints :
  POST /predict          → prédiction unitaire
  POST /predict/batch    → prédiction batch
  POST /anomaly          → détection d'anomalie unitaire
  GET  /stats            → statistiques du dataset
  GET  /models           → résultats des modèles entraînés
  GET  /health           → santé de l'API
"""

import sys, os, json, logging
from pathlib import Path
from typing import Optional

sys.path.insert(0, str(Path(__file__).parent.parent))

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from agents.prediction_agent import PredictionAgent
from agents.anomaly_agent    import AnomalyAgent

# ── Logging ──────────────────────────────────────────────────────────
logging.basicConfig(level=logging.INFO,
                    format="%(asctime)s [%(name)s] %(levelname)s: %(message)s")
logger = logging.getLogger("API")

# ── App ───────────────────────────────────────────────────────────────
app = FastAPI(
    title="Maintenance Prédictive API",
    description="API de prédiction de pannes industrielles par Machine Learning",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Chargement des agents ─────────────────────────────────────────────
MODELS_DIR   = Path(__file__).parent.parent / "models"
RESULTS_FILE = MODELS_DIR / "training_results.json"
DATA_FILE    = Path(__file__).parent.parent / "data" / "data_cleaned.csv"

pred_agent   = PredictionAgent()
anomaly_agent = AnomalyAgent()

@app.on_event("startup")
async def startup():
    try:
        pred_agent.load(
            str(MODELS_DIR / "best_model.pkl"),
            str(MODELS_DIR / "feature_agent.pkl"),
        )
        anomaly_agent.load(str(MODELS_DIR / "anomaly_agent.pkl"))
        logger.info("✅ Agents chargés avec succès")
    except FileNotFoundError:
        logger.warning(
            "⚠️  Modèles non trouvés. Lancez train_pipeline.py d'abord."
        )


# ── Schémas Pydantic ─────────────────────────────────────────────────
class SensorInput(BaseModel):
    machine_id:          str   = Field(default="M-000", example="M-001")
    type:                str   = Field(default="M",     example="M", description="L, M ou H")
    air_temperature:     float = Field(..., example=300.5,  description="Température ambiante (K)")
    process_temperature: float = Field(..., example=310.2,  description="Température processus (K)")
    rotational_speed:    int   = Field(..., example=1500,   description="Vitesse rotation (rpm)")
    torque:              float = Field(..., example=40.0,   description="Couple moteur (Nm)")
    tool_wear:           int   = Field(..., example=120,    description="Usure outil (min)")

    class Config:
        json_schema_extra = {
            "example": {
                "machine_id": "M-001",
                "type": "M",
                "air_temperature": 300.5,
                "process_temperature": 310.2,
                "rotational_speed": 1500,
                "torque": 40.0,
                "tool_wear": 120,
            }
        }


class BatchInput(BaseModel):
    machines: list[SensorInput]


# ── Endpoints ─────────────────────────────────────────────────────────

@app.get("/health")
def health():
    return {
        "status": "ok",
        "model_loaded": pred_agent.model is not None,
        "model_name":   pred_agent.model_name,
    }


@app.post("/predict")
def predict(data: SensorInput):
    if pred_agent.model is None:
        raise HTTPException(503, "Modèle non chargé — lancez train_pipeline.py")
    try:
        result = pred_agent.predict(data.model_dump())
        return {
            "machine_id":           result.machine_id,
            "failure_prediction":   result.failure_prediction,
            "failure_probability":  result.failure_probability,
            "risk_level":           result.risk_level,
            "rul_estimate":         result.rul_estimate,
            "failure_causes":       result.failure_causes,
            "recommendations":      result.recommendations,
            "feature_contributions": result.feature_contributions,
        }
    except Exception as e:
        logger.error(f"Erreur predict: {e}")
        raise HTTPException(500, str(e))


@app.post("/predict/batch")
def predict_batch(data: BatchInput):
    if pred_agent.model is None:
        raise HTTPException(503, "Modèle non chargé")
    records = [m.model_dump() for m in data.machines]
    results = pred_agent.predict_batch(records)
    return [
        {
            "machine_id":           r.machine_id,
            "failure_prediction":   r.failure_prediction,
            "failure_probability":  r.failure_probability,
            "risk_level":           r.risk_level,
            "rul_estimate":         r.rul_estimate,
            "failure_causes":       r.failure_causes,
            "recommendations":      r.recommendations,
        }
        for r in results
    ]


@app.post("/anomaly")
def detect_anomaly(data: SensorInput):
    if not anomaly_agent._fitted:
        raise HTTPException(503, "AnomalyAgent non chargé")
    result = anomaly_agent.detect(data.model_dump())
    return {
        "machine_id":         result.machine_id,
        "is_anomaly":         result.is_anomaly,
        "anomaly_score":      result.anomaly_score,
        "zscore_max":         result.zscore_max,
        "anomalous_sensors":  result.anomalous_sensors,
    }


@app.get("/models")
def get_model_results():
    if not RESULTS_FILE.exists():
        raise HTTPException(404, "Résultats d'entraînement non trouvés — lancez train_pipeline.py")
    with open(RESULTS_FILE) as f:
        return json.load(f)


@app.get("/stats")
def get_stats():
    """Retourne les statistiques du dataset nettoyé."""
    if not DATA_FILE.exists():
        raise HTTPException(404, "data_cleaned.csv non trouvé — lancez train_pipeline.py")
    import pandas as pd
    df = pd.read_csv(DATA_FILE)

    numeric_cols = ["air_temperature", "process_temperature",
                    "rotational_speed", "torque", "tool_wear"]

    return {
        "total_records":  len(df),
        "failure_count":  int(df["machine_failure"].sum()),
        "failure_rate":   round(float(df["machine_failure"].mean()), 4),
        "failure_types": {
            col: int(df[col].sum())
            for col in ["twf", "hdf", "pwf", "osf", "rnf"]
            if col in df.columns
        },
        "product_types":  df["type"].value_counts().to_dict() if "type" in df.columns else {},
        "numeric_stats": {
            col: {
                "mean": round(float(df[col].mean()), 2),
                "std":  round(float(df[col].std()),  2),
                "min":  round(float(df[col].min()),  2),
                "max":  round(float(df[col].max()),  2),
            }
            for col in numeric_cols if col in df.columns
        },
    }


# ── Run ───────────────────────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)



React js :

data_agent : 
"""
Agent 1 — DataAgent
Responsabilité : Chargement, nettoyage et validation de data.csv
Colonnes attendues : udi, product_id, type, air_temperature, process_temperature,
                     rotational_speed, torque, tool_wear, machine_failure,
                     twf, hdf, pwf, osf, rnf
"""

import pandas as pd
import numpy as np
from pathlib import Path
import logging
import json

logging.basicConfig(level=logging.INFO, format="[DataAgent] %(levelname)s: %(message)s")
logger = logging.getLogger("DataAgent")

EXPECTED_COLUMNS = [
    "udi", "product_id", "type",
    "air_temperature", "process_temperature",
    "rotational_speed", "torque", "tool_wear",
    "machine_failure", "twf", "hdf", "pwf", "osf", "rnf",
]

NUMERIC_FEATURES = [
    "air_temperature", "process_temperature",
    "rotational_speed", "torque", "tool_wear",
]


class DataAgent:
    def __init__(self, csv_path: str = "data/data.csv"):
        self.csv_path = csv_path
        self.df: pd.DataFrame | None = None
        self.report: dict = {}

    # ------------------------------------------------------------------
    # 1. Chargement
    # ------------------------------------------------------------------
    def load(self) -> pd.DataFrame:
        path = Path(self.csv_path)
        if not path.exists():
            raise FileNotFoundError(
                f"❌ Fichier introuvable : {self.csv_path}\n"
                f"   Placez votre fichier dans : {path.resolve()}"
            )

        self.df = pd.read_csv(self.csv_path)

        # Normaliser les noms de colonnes (minuscules, espaces → _)
        self.df.columns = (
            self.df.columns.str.strip()
                           .str.lower()
                           .str.replace(" ", "_")
                           .str.replace("[^a-z0-9_]", "", regex=True)
        )

        # Vérification des colonnes obligatoires
        missing_cols = [c for c in EXPECTED_COLUMNS if c not in self.df.columns]
        if missing_cols:
            raise ValueError(f"Colonnes manquantes dans data.csv : {missing_cols}")

        logger.info(f"✅ data.csv chargé — {self.df.shape[0]} lignes × {self.df.shape[1]} colonnes")
        logger.info(f"   Taux de panne : {self.df['machine_failure'].mean()*100:.2f}%")
        return self.df

    # ------------------------------------------------------------------
    # 2. Nettoyage
    # ------------------------------------------------------------------
    def clean(self) -> pd.DataFrame:
        if self.df is None:
            raise RuntimeError("Appelez load() d'abord.")

        initial_rows = len(self.df)
        logger.info(f"Nettoyage — {initial_rows} lignes initiales")

        # Valeurs manquantes
        n_missing = self.df.isnull().sum().sum()
        if n_missing > 0:
            logger.info(f"  Valeurs manquantes : {n_missing} → imputation par médiane/mode")
            for col in NUMERIC_FEATURES:
                if col in self.df.columns:
                    self.df[col] = self.df[col].fillna(self.df[col].median())
            for col in ["type", "product_id"]:
                if col in self.df.columns:
                    self.df[col] = self.df[col].fillna(self.df[col].mode()[0])

        # Doublons (hors udi)
        n_dup = self.df.duplicated(
            subset=[c for c in self.df.columns if c != "udi"]
        ).sum()
        if n_dup > 0:
            self.df = self.df.drop_duplicates(
                subset=[c for c in self.df.columns if c != "udi"]
            )
            logger.info(f"  Doublons supprimés : {n_dup}")

        # Valeurs aberrantes (clip IQR 1%-99%)
        n_clipped = 0
        for col in NUMERIC_FEATURES:
            q01 = self.df[col].quantile(0.01)
            q99 = self.df[col].quantile(0.99)
            before = ((self.df[col] < q01) | (self.df[col] > q99)).sum()
            self.df[col] = self.df[col].clip(lower=q01, upper=q99)
            n_clipped += int(before)
        logger.info(f"  Valeurs aberrantes clampées : {n_clipped}")

        # Types corrects
        for col in ["machine_failure", "twf", "hdf", "pwf", "osf", "rnf"]:
            self.df[col] = self.df[col].astype(int)
        for col in NUMERIC_FEATURES:
            self.df[col] = self.df[col].astype(float)

        final_rows = len(self.df)
        logger.info(f"✅ Nettoyage terminé — {final_rows} lignes conservées "
                    f"({initial_rows - final_rows} supprimées)")

        self.report = {
            "initial_rows": initial_rows,
            "final_rows": final_rows,
            "missing_imputed": int(n_missing),
            "duplicates_removed": int(n_dup),
            "outliers_clipped": n_clipped,
            "failure_rate": float(round(self.df["machine_failure"].mean(), 4)),
            "failure_types": {
                col: int(self.df[col].sum())
                for col in ["twf", "hdf", "pwf", "osf", "rnf"]
                if col in self.df.columns
            },
        }
        return self.df

    # ------------------------------------------------------------------
    # 3. Statistiques descriptives
    # ------------------------------------------------------------------
    def describe(self) -> dict:
        if self.df is None:
            raise RuntimeError("Appelez load() d'abord.")
        return {
            "shape": list(self.df.shape),
            "failure_rate": float(self.df["machine_failure"].mean()),
            "failure_types": self.report.get("failure_types", {}),
            "numeric_stats": {
                col: {
                    "mean": round(float(self.df[col].mean()), 2),
                    "std":  round(float(self.df[col].std()), 2),
                    "min":  round(float(self.df[col].min()), 2),
                    "max":  round(float(self.df[col].max()), 2),
                }
                for col in NUMERIC_FEATURES if col in self.df.columns
            },
        }

    # ------------------------------------------------------------------
    # 4. Sauvegarde du dataset nettoyé
    # ------------------------------------------------------------------
    def save_cleaned(self, path: str = "data/data_cleaned.csv") -> None:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        self.df.to_csv(path, index=False)
        logger.info(f"Dataset nettoyé sauvegardé → {path}")


# -----------------------------------------------------------------------
# Exécution autonome
# -----------------------------------------------------------------------
if __name__ == "__main__":
    agent = DataAgent("data/data.csv")
    df = agent.load()
    df = agent.clean()
    stats = agent.describe()
    agent.save_cleaned()
    print(json.dumps({k: v for k, v in stats.items() if k != "numeric_stats"}, indent=2))


feature_engineering :

"""
Agent 2 — FeatureAgent
Responsabilité : Feature engineering, encodage, normalisation, sélection de variables.
Travaille sur les données réelles issues de data.csv
"""

import pandas as pd
import numpy as np
from sklearn.preprocessing import StandardScaler, LabelEncoder
from sklearn.feature_selection import mutual_info_classif
from pathlib import Path
import pickle
import logging

logging.basicConfig(level=logging.INFO, format="[FeatureAgent] %(levelname)s: %(message)s")
logger = logging.getLogger("FeatureAgent")

TARGET = "machine_failure"
DROP_COLS = {"udi", "product_id", TARGET, "twf", "hdf", "pwf", "osf", "rnf"}


class FeatureAgent:
    def __init__(self):
        self.scaler = StandardScaler()
        self.le_type = LabelEncoder()
        self.selected_features: list[str] = []
        self._fitted = False

    # ------------------------------------------------------------------
    # 1. Création de features dérivées
    # ------------------------------------------------------------------
    def create_features(self, df: pd.DataFrame) -> pd.DataFrame:
        logger.info("Création des features dérivées…")
        df = df.copy()

        # Encodage type produit
        if "type" in df.columns:
            if self._fitted:
                df["type_encoded"] = self.le_type.transform(
                    df["type"].map(lambda x: x if x in self.le_type.classes_ else self.le_type.classes_[0])
                )
            else:
                df["type_encoded"] = self.le_type.fit_transform(df["type"])

        # ── Thermique ──
        df["temp_diff"]        = df["process_temperature"] - df["air_temperature"]
        df["temp_ratio"]       = df["process_temperature"] / (df["air_temperature"] + 1e-6)
        df["overheating_risk"] = (df["temp_diff"] < 8.6).astype(int)

        # ── Mécanique ──
        df["power"]            = df["torque"] * df["rotational_speed"] * (2 * np.pi / 60)
        df["mechanical_stress"]= df["torque"] * df["tool_wear"]
        df["speed_torque"]     = df["rotational_speed"] / (df["torque"] + 1e-6)
        df["overstrain_risk"]  = ((df["tool_wear"] > 180) & (df["torque"] > 62)).astype(int)

        # ── Usure ──
        df["tool_wear_pct"]    = df["tool_wear"] / 250.0
        df["wear_critical"]    = (df["tool_wear"] > 200).astype(int)

        # ── Puissance ──
        df["power_low_risk"]   = (df["power"] < 3500).astype(int)
        df["power_high_risk"]  = (df["power"] > 9000).astype(int)

        # ── Score composite ──
        df["risk_score"] = (
            df["overheating_risk"] * 0.30 +
            df["overstrain_risk"]  * 0.25 +
            df["wear_critical"]    * 0.25 +
            df["power_low_risk"]   * 0.10 +
            df["power_high_risk"]  * 0.10
        )

        # ── Interactions ──
        df["temp_x_wear"]      = df["temp_diff"] * df["tool_wear_pct"]
        df["speed_x_torque"]   = df["rotational_speed"] * df["torque"]
        df["wear_x_temp"]      = df["tool_wear_pct"] * df["process_temperature"]

        logger.info(f"  {df.shape[1]} colonnes après feature engineering")
        return df

    # ------------------------------------------------------------------
    # 2. Normalisation
    # ------------------------------------------------------------------
    def _get_numeric_cols(self, df: pd.DataFrame) -> list[str]:
        return [
            c for c in df.columns
            if df[c].dtype in [np.float64, np.float32, np.int64, np.int32]
            and c not in DROP_COLS
        ]

    def scale(self, df: pd.DataFrame, fit: bool = True) -> pd.DataFrame:
        df = df.copy()
        num_cols = self._get_numeric_cols(df)
        if fit:
            df[num_cols] = self.scaler.fit_transform(df[num_cols])
        else:
            df[num_cols] = self.scaler.transform(df[num_cols])
        logger.info(f"  {len(num_cols)} features normalisées (fit={fit})")
        return df

    # ------------------------------------------------------------------
    # 3. Sélection par mutual information
    # ------------------------------------------------------------------
    def select_features(self, df: pd.DataFrame, k: int = 15) -> tuple[pd.DataFrame, list[str]]:
        candidate_cols = [c for c in df.columns if c not in DROP_COLS and c != "type"]
        X = df[candidate_cols]
        y = df[TARGET]

        scores = mutual_info_classif(X, y, random_state=42)
        ranking = pd.Series(scores, index=candidate_cols).sort_values(ascending=False)

        self.selected_features = ranking.head(k).index.tolist()
        logger.info(f"  Top {k} features sélectionnées par mutual information")
        for feat, sc in ranking.head(k).items():
            logger.info(f"    {feat:30s} score={sc:.4f}")

        return df[self.selected_features + [TARGET]], self.selected_features

    # ------------------------------------------------------------------
    # 4. Pipeline complet
    # ------------------------------------------------------------------
    def fit_transform(self, df: pd.DataFrame, k: int = 15) -> tuple[pd.DataFrame, list[str]]:
        self._fitted = False
        df = self.create_features(df)
        self._fitted = True
        df = self.scale(df, fit=True)
        df, feats = self.select_features(df, k=k)
        return df, feats

    def transform(self, df: pd.DataFrame) -> pd.DataFrame:
        """Transforme de nouvelles données (sans re-fit)."""
        df = self.create_features(df)
        df = self.scale(df, fit=False)
        # Ajouter colonnes manquantes avec 0
        for col in self.selected_features:
            if col not in df.columns:
                df[col] = 0.0
        return df[self.selected_features]

    # ------------------------------------------------------------------
    # 5. Persistance
    # ------------------------------------------------------------------
    def save(self, path: str = "models/feature_agent.pkl") -> None:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        with open(path, "wb") as f:
            pickle.dump({
                "scaler": self.scaler,
                "le_type": self.le_type,
                "selected_features": self.selected_features,
            }, f)
        logger.info(f"FeatureAgent sauvegardé → {path}")

    def load(self, path: str = "models/feature_agent.pkl") -> None:
        with open(path, "rb") as f:
            d = pickle.load(f)
        self.scaler          = d["scaler"]
        self.le_type         = d["le_type"]
        self.selected_features = d["selected_features"]
        self._fitted = True
        logger.info(f"FeatureAgent chargé depuis {path}")


# -----------------------------------------------------------------------
if __name__ == "__main__":
    import sys; sys.path.insert(0, ".")
    from agents.data_agent import DataAgent

    da = DataAgent("data/data.csv")
    df = da.load(); df = da.clean()

    fa = FeatureAgent()
    df_feat, feats = fa.fit_transform(df)
    fa.save()
    df_feat.to_csv("data/features.csv", index=False)
    print(f"\n✅ {len(feats)} features prêtes pour l'entraînement")



training_agent : 

"""
Agent 3 — TrainingAgent
Responsabilité : Entraînement, évaluation, comparaison et sauvegarde des modèles ML.
"""

import numpy as np
import pandas as pd
import pickle, json, logging
from pathlib import Path
from dataclasses import dataclass, field, asdict

from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    precision_recall_fscore_support, roc_auc_score,
    accuracy_score, confusion_matrix,
)

logging.basicConfig(level=logging.INFO, format="[TrainingAgent] %(levelname)s: %(message)s")
logger = logging.getLogger("TrainingAgent")

TARGET = "machine_failure"


@dataclass
class ModelResult:
    name: str
    accuracy: float
    precision: float
    recall: float
    f1: float
    roc_auc: float
    cv_mean: float
    cv_std: float
    confusion_matrix: list = field(default_factory=list)


class TrainingAgent:
    MODELS = {
        "RandomForest": RandomForestClassifier(
            n_estimators=200, max_depth=10,
            class_weight="balanced", random_state=42, n_jobs=-1,
        ),
        "GradientBoosting": GradientBoostingClassifier(
            n_estimators=150, max_depth=5, learning_rate=0.1, random_state=42,
        ),
        "LogisticRegression": LogisticRegression(
            class_weight="balanced", max_iter=500, random_state=42,
        ),
    }

    def __init__(self, test_size: float = 0.2):
        self.test_size = test_size
        self.results: dict[str, ModelResult] = {}
        self.best_model = None
        self.best_model_name: str = ""
        self.feature_names: list[str] = []
        self.X_train = self.X_test = self.y_train = self.y_test = None

    # ------------------------------------------------------------------
    def split(self, df: pd.DataFrame) -> None:
        feature_cols = [c for c in df.columns if c != TARGET]
        self.feature_names = feature_cols
        X = df[feature_cols].values
        y = df[TARGET].values

        self.X_train, self.X_test, self.y_train, self.y_test = train_test_split(
            X, y, test_size=self.test_size, stratify=y, random_state=42
        )
        logger.info(
            f"Split — Train: {len(self.X_train)} | Test: {len(self.X_test)} | "
            f"Taux panne train: {self.y_train.mean()*100:.1f}%"
        )

    # ------------------------------------------------------------------
    def train_all(self) -> dict[str, ModelResult]:
        if self.X_train is None:
            raise RuntimeError("Appelez split() d'abord.")

        cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

        for name, model in self.MODELS.items():
            logger.info(f"Entraînement {name}…")
            model.fit(self.X_train, self.y_train)

            y_pred  = model.predict(self.X_test)
            y_proba = (
                model.predict_proba(self.X_test)[:, 1]
                if hasattr(model, "predict_proba") else y_pred.astype(float)
            )

            p, r, f1, _ = precision_recall_fscore_support(
                self.y_test, y_pred, average="binary", zero_division=0
            )
            auc = roc_auc_score(self.y_test, y_proba)
            acc = accuracy_score(self.y_test, y_pred)
            cm  = confusion_matrix(self.y_test, y_pred).tolist()

            cv_scores = cross_val_score(
                model, self.X_train, self.y_train, cv=cv, scoring="f1", n_jobs=-1
            )

            self.results[name] = ModelResult(
                name=name,
                accuracy=round(float(acc), 4),
                precision=round(float(p), 4),
                recall=round(float(r), 4),
                f1=round(float(f1), 4),
                roc_auc=round(float(auc), 4),
                cv_mean=round(float(cv_scores.mean()), 4),
                cv_std=round(float(cv_scores.std()), 4),
                confusion_matrix=cm,
            )
            r_ = self.results[name]
            logger.info(
                f"  {name}: F1={r_.f1:.3f} | AUC={r_.roc_auc:.3f} | "
                f"CV={r_.cv_mean:.3f}±{r_.cv_std:.3f}"
            )

        return self.results

    # ------------------------------------------------------------------
    def select_best(self) -> tuple[object, str]:
        self.best_model_name = max(self.results, key=lambda n: self.results[n].cv_mean)
        self.best_model = self.MODELS[self.best_model_name]
        logger.info(
            f"✅ Meilleur modèle : {self.best_model_name} "
            f"(CV F1={self.results[self.best_model_name].cv_mean:.3f})"
        )
        return self.best_model, self.best_model_name

    # ------------------------------------------------------------------
    def feature_importance(self) -> pd.Series | None:
        if not hasattr(self.best_model, "feature_importances_"):
            return None
        imp = pd.Series(
            self.best_model.feature_importances_, index=self.feature_names
        ).sort_values(ascending=False)
        logger.info("Top 5 features importantes :")
        for f, s in imp.head(5).items():
            logger.info(f"  {f}: {s:.4f}")
        return imp

    # ------------------------------------------------------------------
    def save(self,
             model_path:   str = "models/best_model.pkl",
             results_path: str = "models/training_results.json") -> None:
        Path(model_path).parent.mkdir(parents=True, exist_ok=True)
        with open(model_path, "wb") as f:
            pickle.dump({
                "model": self.best_model,
                "model_name": self.best_model_name,
                "feature_names": self.feature_names,
            }, f)
        with open(results_path, "w") as f:
            json.dump({n: asdict(r) for n, r in self.results.items()}, f, indent=2)
        logger.info(f"Modèle → {model_path} | Résultats → {results_path}")

    def load(self, model_path: str = "models/best_model.pkl") -> None:
        with open(model_path, "rb") as f:
            d = pickle.load(f)
        self.best_model      = d["model"]
        self.best_model_name = d["model_name"]
        self.feature_names   = d["feature_names"]
        logger.info(f"Modèle chargé : {self.best_model_name}")


# -----------------------------------------------------------------------
if __name__ == "__main__":
    import sys; sys.path.insert(0, ".")
    from agents.data_agent    import DataAgent
    from agents.feature_agent import FeatureAgent

    da = DataAgent("data/data.csv")
    df = da.load(); df = da.clean()

    fa = FeatureAgent()
    df_feat, _ = fa.fit_transform(df)
    fa.save()

    ta = TrainingAgent()
    ta.split(df_feat)
    ta.train_all()
    ta.select_best()
    ta.feature_importance()
    ta.save()

    print("\n📊 Résultats :")
    for name, r in ta.results.items():
        print(f"  {name:25s} F1={r.f1:.3f}  AUC={r.roc_auc:.3f}  CV={r.cv_mean:.3f}±{r.cv_std:.3f}")


prediction_agent : 

"""
Agent 4 — PredictionAgent
Responsabilité : Prédiction temps-réel, scoring de risque, recommandations.
"""

import numpy as np
import pandas as pd
import pickle, logging
from dataclasses import dataclass
from typing import Optional
from pathlib import Path

logging.basicConfig(level=logging.INFO, format="[PredictionAgent] %(levelname)s: %(message)s")
logger = logging.getLogger("PredictionAgent")


@dataclass
class PredictionResult:
    machine_id: str
    failure_prediction: int        # 0=normal, 1=panne
    failure_probability: float     # [0-1]
    risk_level: str                # LOW / MEDIUM / HIGH / CRITICAL
    rul_estimate: int              # Remaining Useful Life (minutes)
    failure_causes: list[str]
    recommendations: list[str]
    feature_contributions: dict


FAILURE_RULES = {
    "Tool Wear Failure (TWF)":       lambda d: d.get("tool_wear", 0) > 200,
    "Heat Dissipation Failure (HDF)": lambda d: (
        d.get("process_temperature", 310) - d.get("air_temperature", 300)
    ) < 8.6,
    "Power Failure (PWF)":           lambda d: (
        d.get("power", 5000) < 3500 or d.get("power", 5000) > 9000
    ),
    "Overstrain Failure (OSF)":      lambda d: (
        d.get("tool_wear", 0) > 180 and d.get("torque", 40) > 62
    ),
}

RECOMMENDATIONS = {
    "Tool Wear Failure (TWF)":        "🔧 Remplacer l'outil immédiatement (usure > 80%)",
    "Heat Dissipation Failure (HDF)": "🌡️ Vérifier le système de refroidissement — ΔT insuffisant",
    "Power Failure (PWF)":            "⚡ Inspecter l'alimentation et le moteur",
    "Overstrain Failure (OSF)":       "⚙️ Réduire la charge mécanique — couple trop élevé",
}


class PredictionAgent:
    def __init__(self):
        self.model          = None
        self.model_name     = ""
        self.feature_agent  = None
        self.feature_names: list[str] = []

    # ------------------------------------------------------------------
    def load(self,
             model_path:   str = "models/best_model.pkl",
             feature_path: str = "models/feature_agent.pkl") -> None:
        import sys, os
        sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        from agents.feature_agent import FeatureAgent

        with open(model_path, "rb") as f:
            d = pickle.load(f)
        self.model        = d["model"]
        self.model_name   = d["model_name"]
        self.feature_names = d["feature_names"]

        self.feature_agent = FeatureAgent()
        self.feature_agent.load(feature_path)
        logger.info(f"PredictionAgent prêt — modèle : {self.model_name}")

    # ------------------------------------------------------------------
    def predict(self, sensor_data: dict) -> PredictionResult:
        if self.model is None:
            raise RuntimeError("Appelez load() d'abord.")

        df = pd.DataFrame([sensor_data])
        if "type" not in df.columns:
            df["type"] = "M"

        df_feat = self.feature_agent.transform(df)

        # Ajouter colonnes manquantes
        for col in self.feature_names:
            if col not in df_feat.columns:
                df_feat[col] = 0.0

        X = df_feat[self.feature_names].values

        pred  = int(self.model.predict(X)[0])
        proba = float(
            self.model.predict_proba(X)[0, 1]
            if hasattr(self.model, "predict_proba") else pred
        )

        risk  = self._risk_level(proba)
        causes = [n for n, rule in FAILURE_RULES.items() if rule(sensor_data)]
        recs   = [RECOMMENDATIONS[c] for c in causes if c in RECOMMENDATIONS]
        if not recs:
            recs = ["✅ Machine opérationnelle — surveillance standard"] if proba < 0.5 \
                   else ["⚠️ Anomalie détectée — inspecter la machine"]

        rul    = self._rul(sensor_data, proba)
        contrib = self._contributions(df_feat)

        return PredictionResult(
            machine_id          = sensor_data.get("machine_id", "M-000"),
            failure_prediction  = pred,
            failure_probability = round(proba, 4),
            risk_level          = risk,
            rul_estimate        = rul,
            failure_causes      = causes,
            recommendations     = recs,
            feature_contributions = contrib,
        )

    def predict_batch(self, records: list[dict]) -> list[PredictionResult]:
        results = []
        for rec in records:
            try:
                results.append(self.predict(rec))
            except Exception as e:
                logger.error(f"Erreur {rec.get('machine_id','?')}: {e}")
        return results

    # ------------------------------------------------------------------
    def _risk_level(self, p: float) -> str:
        if p < 0.3:   return "LOW"
        elif p < 0.5: return "MEDIUM"
        elif p < 0.7: return "HIGH"
        else:         return "CRITICAL"

    def _rul(self, data: dict, proba: float) -> int:
        wear_remaining = max(0, 250 - data.get("tool_wear", 0))
        return max(0, int(wear_remaining - proba * 50))

    def _contributions(self, df_feat: pd.DataFrame) -> dict:
        if not hasattr(self.model, "feature_importances_"):
            return {}
        imp = self.model.feature_importances_
        c = {
            f: round(float(imp[i] * abs(float(df_feat[f].iloc[0]))), 4)
            for i, f in enumerate(self.feature_names)
            if f in df_feat.columns
        }
        return dict(sorted(c.items(), key=lambda x: x[1], reverse=True)[:5])


# -----------------------------------------------------------------------
if __name__ == "__main__":
    agent = PredictionAgent()
    agent.load()

    tests = [
        {"machine_id": "M-001", "type": "M", "air_temperature": 300.0,
         "process_temperature": 310.5, "rotational_speed": 1550,
         "torque": 38.5, "tool_wear": 80},
        {"machine_id": "M-002", "type": "H", "air_temperature": 305.0,
         "process_temperature": 312.0, "rotational_speed": 1250,
         "torque": 65.0, "tool_wear": 220},
    ]
    for t in tests:
        r = agent.predict(t)
        print(f"\n{r.machine_id}: {'⛔ PANNE' if r.failure_prediction else '✅ OK'} "
              f"({r.failure_probability:.1%}) — {r.risk_level} — RUL={r.rul_estimate}min")
        for rec in r.recommendations:
            print(f"  → {rec}")

train_test : 

"""
train_pipeline.py
-----------------
Script principal : entraîne tous les agents sur data.csv
Usage :  python train_pipeline.py [--csv data/data.csv]
"""

import argparse, sys, json, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from agents.data_agent       import DataAgent
from agents.feature_agent    import FeatureAgent
from agents.training_agent   import TrainingAgent
from agents.anomaly_agent    import AnomalyAgent


def run(csv_path: str = "data/data.csv"):
    t0 = time.time()
    print("=" * 60)
    print("  PIPELINE MAINTENANCE PRÉDICTIVE")
    print("=" * 60)

    # ── 1. Données ──────────────────────────────────────────────────
    print("\n[1/4] DataAgent — Chargement et nettoyage…")
    da = DataAgent(csv_path)
    df = da.load()
    df = da.clean()
    stats = da.describe()
    da.save_cleaned("data/data_cleaned.csv")
    print(f"  ✅ {stats['shape'][0]} lignes — taux de panne : {stats['failure_rate']*100:.2f}%")
    print(f"  Types de pannes : {stats['failure_types']}")

    # ── 2. Features ─────────────────────────────────────────────────
    print("\n[2/4] FeatureAgent — Feature engineering…")
    fa = FeatureAgent()
    df_feat, selected = fa.fit_transform(df, k=15)
    fa.save("models/feature_agent.pkl")
    df_feat.to_csv("data/features.csv", index=False)
    print(f"  ✅ {len(selected)} features sélectionnées")

    # ── 3. Entraînement ─────────────────────────────────────────────
    print("\n[3/4] TrainingAgent — Entraînement des modèles…")
    ta = TrainingAgent(test_size=0.2)
    ta.split(df_feat)
    ta.train_all()
    ta.select_best()
    imp = ta.feature_importance()
    ta.save("models/best_model.pkl", "models/training_results.json")

    print(f"\n  📊 Résultats :")
    for name, r in ta.results.items():
        marker = "→" if name == ta.best_model_name else " "
        print(f"  {marker} {name:25s} F1={r.f1:.3f}  AUC={r.roc_auc:.3f}  CV={r.cv_mean:.3f}±{r.cv_std:.3f}")

    # ── 4. Anomalies ─────────────────────────────────────────────────
    print("\n[4/4] AnomalyAgent — Entraînement Isolation Forest…")
    contamination = min(0.1, max(0.01, stats["failure_rate"]))
    aa = AnomalyAgent(contamination=contamination)
    aa.fit(df)
    aa.save("models/anomaly_agent.pkl")

    # Résumé des anomalies sur l'ensemble
    result_df = aa.detect_batch(df)
    n_anom = result_df["is_anomaly"].sum()
    print(f"  ✅ {n_anom} anomalies détectées ({n_anom/len(df)*100:.1f}%)")

    elapsed = time.time() - t0
    print(f"\n{'='*60}")
    print(f"  ✅ Pipeline terminé en {elapsed:.1f}s")
    print(f"  Modèles sauvegardés dans ./models/")
    print(f"{'='*60}\n")

    return {
        "data_stats": stats,
        "best_model": ta.best_model_name,
        "best_f1": ta.results[ta.best_model_name].f1,
        "best_auc": ta.results[ta.best_model_name].roc_auc,
        "selected_features": selected,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv", default="data/data.csv", help="Chemin vers data.csv")
    args = parser.parse_args()

    summary = run(args.csv)
    print(json.dumps(summary, indent=2))


training_agent : 

"""
Agent 3 — TrainingAgent
Responsabilité : Entraînement, évaluation, comparaison et sauvegarde des modèles ML.
"""

import numpy as np
import pandas as pd
import pickle, json, logging
from pathlib import Path
from dataclasses import dataclass, field, asdict

from sklearn.model_selection import train_test_split, StratifiedKFold, cross_val_score
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    precision_recall_fscore_support, roc_auc_score,
    accuracy_score, confusion_matrix,
)

logging.basicConfig(level=logging.INFO, format="[TrainingAgent] %(levelname)s: %(message)s")
logger = logging.getLogger("TrainingAgent")

TARGET = "machine_failure"


@dataclass
class ModelResult:
    name: str
    accuracy: float
    precision: float
    recall: float
    f1: float
    roc_auc: float
    cv_mean: float
    cv_std: float
    confusion_matrix: list = field(default_factory=list)


class TrainingAgent:
    MODELS = {
        "RandomForest": RandomForestClassifier(
            n_estimators=200, max_depth=10,
            class_weight="balanced", random_state=42, n_jobs=-1,
        ),
        "GradientBoosting": GradientBoostingClassifier(
            n_estimators=150, max_depth=5, learning_rate=0.1, random_state=42,
        ),
        "LogisticRegression": LogisticRegression(
            class_weight="balanced", max_iter=500, random_state=42,
        ),
    }

    def __init__(self, test_size: float = 0.2):
        self.test_size = test_size
        self.results: dict[str, ModelResult] = {}
        self.best_model = None
        self.best_model_name: str = ""
        self.feature_names: list[str] = []
        self.X_train = self.X_test = self.y_train = self.y_test = None

    # ------------------------------------------------------------------
    def split(self, df: pd.DataFrame) -> None:
        feature_cols = [c for c in df.columns if c != TARGET]
        self.feature_names = feature_cols
        X = df[feature_cols].values
        y = df[TARGET].values

        self.X_train, self.X_test, self.y_train, self.y_test = train_test_split(
            X, y, test_size=self.test_size, stratify=y, random_state=42
        )
        logger.info(
            f"Split — Train: {len(self.X_train)} | Test: {len(self.X_test)} | "
            f"Taux panne train: {self.y_train.mean()*100:.1f}%"
        )

    # ------------------------------------------------------------------
    def train_all(self) -> dict[str, ModelResult]:
        if self.X_train is None:
            raise RuntimeError("Appelez split() d'abord.")

        cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

        for name, model in self.MODELS.items():
            logger.info(f"Entraînement {name}…")
            model.fit(self.X_train, self.y_train)

            y_pred  = model.predict(self.X_test)
            y_proba = (
                model.predict_proba(self.X_test)[:, 1]
                if hasattr(model, "predict_proba") else y_pred.astype(float)
            )

            p, r, f1, _ = precision_recall_fscore_support(
                self.y_test, y_pred, average="binary", zero_division=0
            )
            auc = roc_auc_score(self.y_test, y_proba)
            acc = accuracy_score(self.y_test, y_pred)
            cm  = confusion_matrix(self.y_test, y_pred).tolist()

            cv_scores = cross_val_score(
                model, self.X_train, self.y_train, cv=cv, scoring="f1", n_jobs=-1
            )

            self.results[name] = ModelResult(
                name=name,
                accuracy=round(float(acc), 4),
                precision=round(float(p), 4),
                recall=round(float(r), 4),
                f1=round(float(f1), 4),
                roc_auc=round(float(auc), 4),
                cv_mean=round(float(cv_scores.mean()), 4),
                cv_std=round(float(cv_scores.std()), 4),
                confusion_matrix=cm,
            )
            r_ = self.results[name]
            logger.info(
                f"  {name}: F1={r_.f1:.3f} | AUC={r_.roc_auc:.3f} | "
                f"CV={r_.cv_mean:.3f}±{r_.cv_std:.3f}"
            )

        return self.results

    # ------------------------------------------------------------------
    def select_best(self) -> tuple[object, str]:
        self.best_model_name = max(self.results, key=lambda n: self.results[n].cv_mean)
        self.best_model = self.MODELS[self.best_model_name]
        logger.info(
            f"✅ Meilleur modèle : {self.best_model_name} "
            f"(CV F1={self.results[self.best_model_name].cv_mean:.3f})"
        )
        return self.best_model, self.best_model_name

    # ------------------------------------------------------------------
    def feature_importance(self) -> pd.Series | None:
        if not hasattr(self.best_model, "feature_importances_"):
            return None
        imp = pd.Series(
            self.best_model.feature_importances_, index=self.feature_names
        ).sort_values(ascending=False)
        logger.info("Top 5 features importantes :")
        for f, s in imp.head(5).items():
            logger.info(f"  {f}: {s:.4f}")
        return imp

    # ------------------------------------------------------------------
    def save(self,
             model_path:   str = "models/best_model.pkl",
             results_path: str = "models/training_results.json") -> None:
        Path(model_path).parent.mkdir(parents=True, exist_ok=True)
        with open(model_path, "wb") as f:
            pickle.dump({
                "model": self.best_model,
                "model_name": self.best_model_name,
                "feature_names": self.feature_names,
            }, f)
        with open(results_path, "w") as f:
            json.dump({n: asdict(r) for n, r in self.results.items()}, f, indent=2)
        logger.info(f"Modèle → {model_path} | Résultats → {results_path}")

    def load(self, model_path: str = "models/best_model.pkl") -> None:
        with open(model_path, "rb") as f:
            d = pickle.load(f)
        self.best_model      = d["model"]
        self.best_model_name = d["model_name"]
        self.feature_names   = d["feature_names"]
        logger.info(f"Modèle chargé : {self.best_model_name}")


# -----------------------------------------------------------------------
if __name__ == "__main__":
    import sys; sys.path.insert(0, ".")
    from agents.data_agent    import DataAgent
    from agents.feature_agent import FeatureAgent

    da = DataAgent("data/data.csv")
    df = da.load(); df = da.clean()

    fa = FeatureAgent()
    df_feat, _ = fa.fit_transform(df)
    fa.save()

    ta = TrainingAgent()
    ta.split(df_feat)
    ta.train_all()
    ta.select_best()
    ta.feature_importance()
    ta.save()

    print("\n📊 Résultats :")
    for name, r in ta.results.items():
        print(f"  {name:25s} F1={r.f1:.3f}  AUC={r.roc_auc:.3f}  CV={r.cv_mean:.3f}±{r.cv_std:.3f}")


anomaly_agent : """
Agent 5 — AnomalyAgent
Responsabilité : Détection d'anomalies non-supervisée (Isolation Forest + Z-score).
Complémentaire à la classification — détecte des patterns inattendus.
"""

import numpy as np
import pandas as pd
import pickle, logging
from pathlib import Path
from dataclasses import dataclass

from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

logging.basicConfig(level=logging.INFO, format="[AnomalyAgent] %(levelname)s: %(message)s")
logger = logging.getLogger("AnomalyAgent")

SENSOR_COLS = [
    "air_temperature", "process_temperature",
    "rotational_speed", "torque", "tool_wear",
]


@dataclass
class AnomalyResult:
    machine_id: str
    is_anomaly: bool
    anomaly_score: float        # score brut Isolation Forest (plus négatif = plus anormal)
    zscore_max: float           # z-score max parmi les capteurs
    anomalous_sensors: list[str]  # capteurs déviants (|z| > 3)


class AnomalyAgent:
    def __init__(self, contamination: float = 0.05):
        """
        contamination : fraction estimée d'anomalies dans les données d'entraînement.
        Adapter selon votre dataset réel (taux de panne connu).
        """
        self.contamination = contamination
        self.model  = IsolationForest(
            n_estimators=200,
            contamination=contamination,
            random_state=42,
            n_jobs=-1,
        )
        self.scaler = StandardScaler()
        self._fitted = False

    # ------------------------------------------------------------------
    # 1. Entraînement
    # ------------------------------------------------------------------
    def fit(self, df: pd.DataFrame) -> "AnomalyAgent":
        cols = [c for c in SENSOR_COLS if c in df.columns]
        X = df[cols].values
        X_scaled = self.scaler.fit_transform(X)
        self.model.fit(X_scaled)
        self._sensor_cols = cols
        self._fitted = True
        logger.info(
            f"IsolationForest entraîné sur {len(df)} échantillons "
            f"({int(len(df)*self.contamination)} anomalies estimées)"
        )
        return self

    # ------------------------------------------------------------------
    # 2. Détection batch
    # ------------------------------------------------------------------
    def detect_batch(self, df: pd.DataFrame) -> pd.DataFrame:
        if not self._fitted:
            raise RuntimeError("Appelez fit() d'abord.")

        cols = [c for c in self._sensor_cols if c in df.columns]
        X = df[cols].values
        X_scaled = self.scaler.transform(X)

        scores     = self.model.decision_function(X_scaled)  # plus négatif = + anormal
        predictions = self.model.predict(X_scaled)           # -1=anomalie, 1=normal

        # Z-scores par colonne
        z = np.abs((X - X.mean(axis=0)) / (X.std(axis=0) + 1e-6))

        result = df.copy()
        result["anomaly_score"]   = scores.round(4)
        result["is_anomaly"]      = (predictions == -1).astype(int)
        result["zscore_max"]      = z.max(axis=1).round(3)
        result["anomalous_sensors"] = [
            ",".join([cols[j] for j in range(len(cols)) if z[i, j] > 3])
            for i in range(len(df))
        ]

        n_anom = result["is_anomaly"].sum()
        logger.info(f"Détection batch : {n_anom}/{len(df)} anomalies ({n_anom/len(df)*100:.1f}%)")
        return result

    # ------------------------------------------------------------------
    # 3. Détection unitaire
    # ------------------------------------------------------------------
    def detect(self, sensor_data: dict) -> AnomalyResult:
        if not self._fitted:
            raise RuntimeError("Appelez fit() d'abord.")

        cols = self._sensor_cols
        x = np.array([[sensor_data.get(c, 0) for c in cols]])
        x_scaled = self.scaler.transform(x)

        score = float(self.model.decision_function(x_scaled)[0])
        pred  = int(self.model.predict(x_scaled)[0])  # -1 ou 1

        # Z-score de chaque capteur
        means = self.scaler.mean_
        stds  = np.sqrt(self.scaler.var_) + 1e-6
        z = np.abs((x[0] - means) / stds)
        anomalous = [cols[i] for i in range(len(cols)) if z[i] > 3]

        return AnomalyResult(
            machine_id        = sensor_data.get("machine_id", "M-000"),
            is_anomaly        = pred == -1,
            anomaly_score     = round(score, 4),
            zscore_max        = round(float(z.max()), 3),
            anomalous_sensors = anomalous,
        )

    # ------------------------------------------------------------------
    # 4. Persistance
    # ------------------------------------------------------------------
    def save(self, path: str = "models/anomaly_agent.pkl") -> None:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        with open(path, "wb") as f:
            pickle.dump({
                "model": self.model,
                "scaler": self.scaler,
                "sensor_cols": self._sensor_cols,
                "contamination": self.contamination,
            }, f)
        logger.info(f"AnomalyAgent sauvegardé → {path}")

    def load(self, path: str = "models/anomaly_agent.pkl") -> None:
        with open(path, "rb") as f:
            d = pickle.load(f)
        self.model          = d["model"]
        self.scaler         = d["scaler"]
        self._sensor_cols   = d["sensor_cols"]
        self.contamination  = d["contamination"]
        self._fitted        = True
        logger.info(f"AnomalyAgent chargé depuis {path}")


# -----------------------------------------------------------------------
if __name__ == "__main__":
    import sys; sys.path.insert(0, ".")
    from agents.data_agent import DataAgent

    da = DataAgent("data/data.csv")
    df = da.load(); df = da.clean()

    aa = AnomalyAgent(contamination=0.05)
    aa.fit(df)
    aa.save()

    result_df = aa.detect_batch(df)
    print(f"\nAnomalies détectées : {result_df['is_anomaly'].sum()}")

    # Test unitaire
    test = {"machine_id": "M-999", "air_temperature": 320.0,
            "process_temperature": 340.0, "rotational_speed": 800,
            "torque": 90.0, "tool_wear": 240}
    r = aa.detect(test)
    print(f"Machine {r.machine_id}: anomalie={r.is_anomaly}, score={r.anomaly_score}, "
          f"capteurs suspects={r.anomalous_sensors}")

main.py : 

"""
Backend FastAPI — Maintenance Prédictive
Endpoints :
  POST /predict          → prédiction unitaire
  POST /predict/batch    → prédiction batch
  POST /anomaly          → détection d'anomalie unitaire
  GET  /stats            → statistiques du dataset
  GET  /models           → résultats des modèles entraînés
  GET  /health           → santé de l'API
"""

import sys, os, json, logging
from pathlib import Path
from typing import Optional

sys.path.insert(0, str(Path(__file__).parent.parent))

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from agents.prediction_agent import PredictionAgent
from agents.anomaly_agent    import AnomalyAgent

# ── Logging ──────────────────────────────────────────────────────────
logging.basicConfig(level=logging.INFO,
                    format="%(asctime)s [%(name)s] %(levelname)s: %(message)s")
logger = logging.getLogger("API")

# ── App ───────────────────────────────────────────────────────────────
app = FastAPI(
    title="Maintenance Prédictive API",
    description="API de prédiction de pannes industrielles par Machine Learning",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Chargement des agents ─────────────────────────────────────────────
MODELS_DIR   = Path(__file__).parent.parent / "models"
RESULTS_FILE = MODELS_DIR / "training_results.json"
DATA_FILE    = Path(__file__).parent.parent / "data" / "data_cleaned.csv"

pred_agent   = PredictionAgent()
anomaly_agent = AnomalyAgent()

@app.on_event("startup")
async def startup():
    try:
        pred_agent.load(
            str(MODELS_DIR / "best_model.pkl"),
            str(MODELS_DIR / "feature_agent.pkl"),
        )
        anomaly_agent.load(str(MODELS_DIR / "anomaly_agent.pkl"))
        logger.info("✅ Agents chargés avec succès")
    except FileNotFoundError:
        logger.warning(
            "⚠️  Modèles non trouvés. Lancez train_pipeline.py d'abord."
        )


# ── Schémas Pydantic ─────────────────────────────────────────────────
class SensorInput(BaseModel):
    machine_id:          str   = Field(default="M-000", example="M-001")
    type:                str   = Field(default="M",     example="M", description="L, M ou H")
    air_temperature:     float = Field(..., example=300.5,  description="Température ambiante (K)")
    process_temperature: float = Field(..., example=310.2,  description="Température processus (K)")
    rotational_speed:    int   = Field(..., example=1500,   description="Vitesse rotation (rpm)")
    torque:              float = Field(..., example=40.0,   description="Couple moteur (Nm)")
    tool_wear:           int   = Field(..., example=120,    description="Usure outil (min)")

    class Config:
        json_schema_extra = {
            "example": {
                "machine_id": "M-001",
                "type": "M",
                "air_temperature": 300.5,
                "process_temperature": 310.2,
                "rotational_speed": 1500,
                "torque": 40.0,
                "tool_wear": 120,
            }
        }


class BatchInput(BaseModel):
    machines: list[SensorInput]


# ── Endpoints ─────────────────────────────────────────────────────────

@app.get("/health")
def health():
    return {
        "status": "ok",
        "model_loaded": pred_agent.model is not None,
        "model_name":   pred_agent.model_name,
    }


@app.post("/predict")
def predict(data: SensorInput):
    if pred_agent.model is None:
        raise HTTPException(503, "Modèle non chargé — lancez train_pipeline.py")
    try:
        result = pred_agent.predict(data.model_dump())
        return {
            "machine_id":           result.machine_id,
            "failure_prediction":   result.failure_prediction,
            "failure_probability":  result.failure_probability,
            "risk_level":           result.risk_level,
            "rul_estimate":         result.rul_estimate,
            "failure_causes":       result.failure_causes,
            "recommendations":      result.recommendations,
            "feature_contributions": result.feature_contributions,
        }
    except Exception as e:
        logger.error(f"Erreur predict: {e}")
        raise HTTPException(500, str(e))


@app.post("/predict/batch")
def predict_batch(data: BatchInput):
    if pred_agent.model is None:
        raise HTTPException(503, "Modèle non chargé")
    records = [m.model_dump() for m in data.machines]
    results = pred_agent.predict_batch(records)
    return [
        {
            "machine_id":           r.machine_id,
            "failure_prediction":   r.failure_prediction,
            "failure_probability":  r.failure_probability,
            "risk_level":           r.risk_level,
            "rul_estimate":         r.rul_estimate,
            "failure_causes":       r.failure_causes,
            "recommendations":      r.recommendations,
        }
        for r in results
    ]


@app.post("/anomaly")
def detect_anomaly(data: SensorInput):
    if not anomaly_agent._fitted:
        raise HTTPException(503, "AnomalyAgent non chargé")
    result = anomaly_agent.detect(data.model_dump())
    return {
        "machine_id":         result.machine_id,
        "is_anomaly":         result.is_anomaly,
        "anomaly_score":      result.anomaly_score,
        "zscore_max":         result.zscore_max,
        "anomalous_sensors":  result.anomalous_sensors,
    }


@app.get("/models")
def get_model_results():
    if not RESULTS_FILE.exists():
        raise HTTPException(404, "Résultats d'entraînement non trouvés — lancez train_pipeline.py")
    with open(RESULTS_FILE) as f:
        return json.load(f)


@app.get("/stats")
def get_stats():
    """Retourne les statistiques du dataset nettoyé."""
    if not DATA_FILE.exists():
        raise HTTPException(404, "data_cleaned.csv non trouvé — lancez train_pipeline.py")
    import pandas as pd
    df = pd.read_csv(DATA_FILE)

    numeric_cols = ["air_temperature", "process_temperature",
                    "rotational_speed", "torque", "tool_wear"]

    return {
        "total_records":  len(df),
        "failure_count":  int(df["machine_failure"].sum()),
        "failure_rate":   round(float(df["machine_failure"].mean()), 4),
        "failure_types": {
            col: int(df[col].sum())
            for col in ["twf", "hdf", "pwf", "osf", "rnf"]
            if col in df.columns
        },
        "product_types":  df["type"].value_counts().to_dict() if "type" in df.columns else {},
        "numeric_stats": {
            col: {
                "mean": round(float(df[col].mean()), 2),
                "std":  round(float(df[col].std()),  2),
                "min":  round(float(df[col].min()),  2),
                "max":  round(float(df[col].max()),  2),
            }
            for col in numeric_cols if col in df.columns
        },
    }


# ── Run ───────────────────────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
import { useState, useEffect, useRef } from "react";
import { Chart, registerables } from "https://esm.sh/chart.js@4.4.1";
Chart.register(...registerables);

/* ── helpers ── */
const rnd = (min, max) => +(Math.random() * (max - min) + min).toFixed(2);
const push = (arr, val, n = 30) => { const a = [...arr, val]; return a.length > n ? a.slice(-n) : a; };
const labels = (n = 30) => Array.from({ length: n }, (_, i) => `${i + 1}`);

/* ── thresholds ── */
const classify = (val, w, d) =>
  val >= d ? "danger" : val >= w ? "warn" : "ok";

const STATUS = {
  ok:     { color: "#1D9E75", label: "✓ Normal" },
  warn:   { color: "#EF9F27", label: "~ Modéré" },
  danger: { color: "#E24B4A", label: "⚠ Critique" },
};

/* ── machines ── */
const MACHINES = [
  { id: "M-001", name: "Machine A", product: "L-1001" },
  { id: "M-002", name: "Machine B", product: "M-2045" },
  { id: "M-003", name: "Machine C", product: "H-3012" },
  { id: "M-004", name: "Machine D", product: "L-4088" },
];

/* ── generate new sensor tick ── */
function generateTick(prevWear) {
  const temp = rnd(297, 308);
  const proc = rnd(307, 320);
  const rpm  = rnd(128, 172);
  const torq = rnd(30, 58);
  const wear = +(prevWear + rnd(0.5, 3.5)).toFixed(1);
  const risk = +Math.min(
    58,
    rnd(2, 22) + (proc > 316 ? 14 : 0) + (torq > 52 ? 8 : 0) + (wear > 100 ? 12 : 0)
  ).toFixed(1);
  return { temp, proc, rpm, torq, wear, risk };
}

/* ── Chart component ── */
function LineChart({ id, datasets, min, max, height = 180 }) {
  const ref = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    if (!ref.current) return;
    if (chartRef.current) chartRef.current.destroy();
    chartRef.current = new Chart(ref.current, {
      type: "line",
      data: { labels: labels(), datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 300 },
        plugins: { legend: { display: false } },
        scales: {
          x: {
            ticks: { font: { size: 10 }, color: "#888", maxTicksLimit: 8, autoSkip: true },
            grid: { color: "rgba(128,128,128,.07)" },
          },
          y: {
            min, max,
            ticks: { font: { size: 10 }, color: "#888", maxTicksLimit: 5 },
            grid: { color: "rgba(128,128,128,.07)" },
          },
        },
      },
    });
    return () => chartRef.current?.destroy();
  }, []);

  useEffect(() => {
    if (!chartRef.current) return;
    chartRef.current.data.labels = labels();
    datasets.forEach((ds, i) => {
      chartRef.current.data.datasets[i].data = ds.data;
    });
    chartRef.current.update("none");
  }, [datasets]);

  return (
    <div style={{ position: "relative", height }}>
      <canvas id={id} ref={ref} role="img" aria-label={id} />
    </div>
  );
}

function BarChart({ id, data, min, max, height = 180 }) {
  const ref = useRef(null);
  const chartRef = useRef(null);
  const colors = data.map(v => v > 30 ? "#E24B4A" : v > 15 ? "#EF9F27" : "#1D9E75");

  useEffect(() => {
    if (!ref.current) return;
    if (chartRef.current) chartRef.current.destroy();
    chartRef.current = new Chart(ref.current, {
      type: "bar",
      data: {
        labels: labels(),
        datasets: [{ label: "Risque", data, backgroundColor: colors, borderRadius: 2 }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        animation: { duration: 300 },
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { font: { size: 10 }, color: "#888", autoSkip: true, maxTicksLimit: 8 }, grid: { color: "rgba(128,128,128,.07)" } },
          y: { min, max, ticks: { font: { size: 10 }, color: "#888", maxTicksLimit: 5 }, grid: { color: "rgba(128,128,128,.07)" } },
        },
      },
    });
    return () => chartRef.current?.destroy();
  }, []);

  useEffect(() => {
    if (!chartRef.current) return;
    chartRef.current.data.labels = labels();
    chartRef.current.data.datasets[0].data = data;
    chartRef.current.data.datasets[0].backgroundColor = colors;
    chartRef.current.update("none");
  }, [data]);

  return (
    <div style={{ position: "relative", height }}>
      <canvas id={id} ref={ref} role="img" aria-label={id} />
    </div>
  );
}

function DoughnutChart({ id, height = 180 }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current) return;
    const c = new Chart(ref.current, {
      type: "doughnut",
      data: {
        labels: ["TWF", "HDF", "PWF", "OSF", "RNF"],
        datasets: [{
          data: [12, 8, 5, 9, 3],
          backgroundColor: ["#378ADD", "#D85A30", "#1D9E75", "#7F77DD", "#EF9F27"],
          borderWidth: 0,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true, position: "right",
            labels: { font: { size: 11 }, color: "#888", boxWidth: 12, padding: 8 },
          },
        },
      },
    });
    return () => c.destroy();
  }, []);
  return (
    <div style={{ position: "relative", height }}>
      <canvas id={id} ref={ref} role="img" aria-label="Types de pannes" />
    </div>
  );
}

/* ── KPI card ── */
function KpiCard({ icon, label, value, statusKey }) {
  const s = STATUS[statusKey] || STATUS.ok;
  return (
    <div style={{
      background: "var(--kpi-bg)",
      borderRadius: 8,
      padding: "14px 16px",
      minWidth: 0,
    }}>
      <div style={{ fontSize: 12, color: "#888", marginBottom: 4 }}>
        <span style={{ marginRight: 4 }}>{icon}</span>{label}
      </div>
      <div style={{ fontSize: 22, fontWeight: 500, color: "var(--text)", marginBottom: 2 }}>{value}</div>
      <div style={{ fontSize: 12, color: s.color }}>{s.label}</div>
    </div>
  );
}

/* ── Machine card ── */
function MachineCard({ machine }) {
  const prob = Math.floor(rnd(3, 62));
  const cls = prob > 40 ? "danger" : prob > 20 ? "warn" : "ok";
  const color = STATUS[cls].color;
  const lbl = prob > 40 ? "⚠ Alerte panne" : prob > 20 ? "~ Surveillance" : "✓ Opérationnel";
  return (
    <div style={{
      background: "var(--card-bg)",
      border: "0.5px solid var(--border)",
      borderRadius: 8,
      padding: "12px 14px",
    }}>
      <div style={{ fontWeight: 500, fontSize: 14, color: "var(--text)", marginBottom: 4 }}>
        🖥 {machine.name}
      </div>
      <div style={{ fontSize: 12, color }}>{lbl}</div>
      <div style={{
        height: 4, borderRadius: 2, background: "var(--border)",
        marginTop: 8, overflow: "hidden",
      }}>
        <div style={{
          height: "100%", borderRadius: 2,
          width: `${prob}%`, background: color,
          transition: "width .8s ease",
        }} />
      </div>
      <div style={{ fontSize: 11, color: "#888", marginTop: 4 }}>
        Risque : {prob}% · {machine.product}
      </div>
    </div>
  );
}

/* ── Legend ── */
function Legend({ items }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 8, fontSize: 12, color: "#888" }}>
      {items.map(({ color, label }) => (
        <span key={label} style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <span style={{ width: 10, height: 10, borderRadius: 2, background: color, display: "inline-block" }} />
          {label}
        </span>
      ))}
    </div>
  );
}

/* ── Chart card wrapper ── */
function ChartCard({ title, children, full }) {
  return (
    <div style={{
      background: "var(--card-bg)",
      border: "0.5px solid var(--border)",
      borderRadius: 12,
      padding: 16,
      gridColumn: full ? "1 / -1" : undefined,
    }}>
      <div style={{ fontSize: 13, fontWeight: 500, color: "#888", marginBottom: 10 }}>{title}</div>
      {children}
    </div>
  );
}

/* ── Section title ── */
const STitle = ({ children }) => (
  <div style={{
    fontSize: 11, fontWeight: 500, color: "#888",
    letterSpacing: ".06em", textTransform: "uppercase",
    marginBottom: 10,
  }}>{children}</div>
);

/* ── Pulse dot ── */
const PulseDot = () => (
  <span style={{
    display: "inline-block",
    width: 8, height: 8, borderRadius: "50%",
    background: "#1D9E75",
    animation: "pulse 1.5s infinite",
  }} />
);

/* ════════════════════════════════════
   MAIN COMPONENT
════════════════════════════════════ */
export default function App() {
  /* history arrays */
  const [histTemp, setHistTemp] = useState(() => Array.from({ length: 30 }, () => rnd(298, 305)));
  const [histProc, setHistProc] = useState(() => Array.from({ length: 30 }, () => rnd(308, 315)));
  const [histRpm,  setHistRpm]  = useState(() => Array.from({ length: 30 }, () => rnd(135, 165)));
  const [histTorq, setHistTorq] = useState(() => Array.from({ length: 30 }, () => rnd(35, 55)));
  const [histWear, setHistWear] = useState(() => Array.from({ length: 30 }, (_, i) => 50 + i * 3 + rnd(-2, 4)));
  const [histRisk, setHistRisk] = useState(() => Array.from({ length: 30 }, () => rnd(2, 18)));

  /* current values */
  const [cur, setCur]         = useState(null);
  const [time, setTime]       = useState("--:--:--");
  const [machTick, setMachTick] = useState(0);

  useEffect(() => {
    const tick = () => {
      const prevWear = histWear[histWear.length - 1];
      const v = generateTick(prevWear);
      setCur(v);
      setTime(new Date().toLocaleTimeString("fr-FR"));
      setHistTemp(h => push(h, v.temp));
      setHistProc(h => push(h, v.proc));
      setHistRpm(h  => push(h, v.rpm));
      setHistTorq(h => push(h, v.torq));
      setHistWear(h => push(h, v.wear));
      setHistRisk(h => push(h, v.risk));
      setMachTick(t => t + 1);
    };
    tick();
    const id = setInterval(tick, 2000);
    return () => clearInterval(id);
  }, []);

  const tempStatus = cur ? classify(cur.temp, 304, 306) : "ok";
  const procStatus = cur ? classify(cur.proc, 316, 319) : "ok";
  const rpmStatus  = cur ? classify(cur.rpm, 160, 170)  : "ok";
  const torqStatus = cur ? classify(cur.torq, 52, 56)   : "ok";
  const wearStatus = cur ? classify(cur.wear, 80, 120)  : "ok";
  const riskStatus = cur ? classify(cur.risk, 15, 30)   : "ok";

  /* Chart datasets */
  const tempDatasets = [
    { label: "Temp. air",     data: histTemp, borderColor: "#378ADD", backgroundColor: "rgba(55,138,221,.08)",  borderWidth: 2, pointRadius: 0, tension: .4, fill: true },
    { label: "Temp. process", data: histProc, borderColor: "#D4537E", backgroundColor: "rgba(212,83,126,.08)", borderWidth: 2, pointRadius: 0, tension: .4, fill: true },
  ];
  const rpmDatasets = [
    { label: "RPM/10",    data: histRpm,  borderColor: "#1D9E75", backgroundColor: "rgba(29,158,117,.08)",  borderWidth: 2, pointRadius: 0, tension: .4, fill: true },
    { label: "Couple Nm", data: histTorq, borderColor: "#EF9F27", backgroundColor: "rgba(239,159,39,.08)",  borderWidth: 2, pointRadius: 0, tension: .4, fill: true },
  ];
  const wearDatasets = [
    { label: "Usure", data: histWear, borderColor: "#7F77DD", backgroundColor: "rgba(127,119,221,.10)", borderWidth: 2, pointRadius: 0, tension: .3, fill: true },
  ];

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        :root {
          --bg: #f0efed;
          --card-bg: #ffffff;
          --kpi-bg: #e8e7e4;
          --text: #1a1a18;
          --border: rgba(0,0,0,.12);
        }
        @media (prefers-color-scheme: dark) {
          :root {
            --bg: #1a1a18;
            --card-bg: #242422;
            --kpi-bg: #2e2e2c;
            --text: #f0f0ee;
            --border: rgba(255,255,255,.10);
          }
        }
        body { font-family: 'DM Sans', sans-serif; background: var(--bg); color: var(--text); }
        @keyframes pulse {
          0%,100%{ opacity:1; transform:scale(1); }
          50%{ opacity:.4; transform:scale(1.4); }
        }
      `}</style>

      {/* Header */}
      <div style={{
        background: "var(--card-bg)",
        borderBottom: "0.5px solid var(--border)",
        padding: "14px 24px",
        display: "flex", alignItems: "center", gap: 10,
      }}>
        <PulseDot />
        <span style={{ fontWeight: 500, fontSize: 16, color: "var(--text)" }}>
          Maintenance Prédictive Industrielle
        </span>
        <span style={{ marginLeft: "auto", fontSize: 13, color: "#888" }}>
          Mise à jour toutes les 2s &nbsp;·&nbsp; <strong style={{ color: "var(--text)" }}>{time}</strong>
        </span>
      </div>

      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "20px 20px 40px" }}>

        {/* KPIs */}
        <STitle>Indicateurs machines</STitle>
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
          gap: 10, marginBottom: 20,
        }}>
          <KpiCard icon="🌡" label="Température air"  value={cur ? cur.temp.toFixed(1) + "°C" : "--"}     statusKey={tempStatus} />
          <KpiCard icon="🔥" label="Temp. process"    value={cur ? cur.proc.toFixed(1) + "°C" : "--"}     statusKey={procStatus} />
          <KpiCard icon="🔄" label="Vitesse (RPM)"    value={cur ? (cur.rpm * 10).toFixed(0) : "--"}      statusKey={rpmStatus}  />
          <KpiCard icon="⚡" label="Couple moteur"    value={cur ? cur.torq.toFixed(1) + " Nm" : "--"}    statusKey={torqStatus} />
          <KpiCard icon="🔧" label="Usure outil"      value={cur ? cur.wear.toFixed(0) + " min" : "--"}   statusKey={wearStatus} />
          <KpiCard icon="⚠" label="Risque panne"     value={cur ? cur.risk.toFixed(0) + "%" : "--"}      statusKey={riskStatus} />
        </div>

        {/* Machines */}
        <STitle>État des machines</STitle>
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: 10, marginBottom: 20,
        }}>
          {MACHINES.map(m => <MachineCard key={m.id + machTick} machine={m} />)}
        </div>

        {/* Charts */}
        <STitle>Graphiques temps réel</STitle>
        <div style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 12,
        }}>

          {/* Temperatures — full width */}
          <ChartCard title="Températures en temps réel (30 mesures)" full>
            <Legend items={[
              { color: "#378ADD", label: "Temp. air (°C)" },
              { color: "#D4537E", label: "Temp. process (°C)" },
            ]} />
            <LineChart id="cTemp" datasets={tempDatasets} min={290} max={325} />
          </ChartCard>

          {/* RPM & Torque */}
          <ChartCard title="Vitesse (RPM /10) & Couple (Nm)">
            <Legend items={[
              { color: "#1D9E75", label: "RPM /10" },
              { color: "#EF9F27", label: "Couple Nm" },
            ]} />
            <LineChart id="cRpm" datasets={rpmDatasets} min={20} max={200} />
          </ChartCard>

          {/* Failure distribution */}
          <ChartCard title="Distribution des types de pannes">
            <DoughnutChart id="cFailure" />
          </ChartCard>

          {/* Tool wear */}
          <ChartCard title="Usure outil cumulée (min)">
            <Legend items={[{ color: "#7F77DD", label: "Usure (min)" }]} />
            <LineChart id="cWear" datasets={wearDatasets} min={0} max={200} />
          </ChartCard>

          {/* Risk score */}
          <ChartCard title="Score de risque de panne (%)">
            <BarChart id="cRisk" data={histRisk} min={0} max={60} />
          </ChartCard>

        </div>
      </div>
    </>
  );
}