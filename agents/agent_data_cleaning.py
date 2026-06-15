"""
agents/agent_data_cleaning.py
Nettoyage industriel des données + export CSV.
CORRECTIONS:
  - _export_csv: os.makedirs protégé si export_path est un nom de fichier sans répertoire
  - _clean_missing: recalcul de nb_jours appliqué ligne par ligne (évite broadcast)
"""
import os
import numpy as np
import pandas as pd


class DataCleaningAgent:

    def __init__(self, export_path: str = "dataset/clean_client_energy_dataset.csv"):
        self.logs = []
        self.export_path = export_path

    # =========================================================
    # MAIN
    # =========================================================
    def run(self, df: pd.DataFrame, export_csv: bool = True) -> pd.DataFrame:
        df = df.copy()
        df = self._fix_dates(df)
        df = self._clean_missing(df)
        df = self._remove_duplicates(df)
        df = self._handle_outliers(df)
        df = self._feature_engineering(df)
        if export_csv:
            self._export_csv(df)
        return df

    # =========================================================
    # EXPORT CSV
    # =========================================================
    def _export_csv(self, df: pd.DataFrame):
        # FIX: export_path peut être un simple nom sans répertoire
        parent = os.path.dirname(os.path.abspath(self.export_path))
        os.makedirs(parent, exist_ok=True)
        df.to_csv(self.export_path, index=False, encoding="utf-8-sig")
        self.logs.append(f"CSV exported to: {self.export_path}")

    # =========================================================
    # 1. DATES
    # =========================================================
    def _fix_dates(self, df: pd.DataFrame) -> pd.DataFrame:
        df = df.copy()
        for col in ["date_ancien", "date_nouveau", "date"]:
            if col in df.columns:
                df[col] = pd.to_datetime(df[col], errors="coerce")
        before = len(df)
        df = df.dropna(subset=["date_ancien", "consommation"])
        self.logs.append(f"Invalid dates/null consommation removed: {before - len(df)}")
        return df

    # =========================================================
    # 2. MISSING VALUES
    # =========================================================
    def _clean_missing(self, df: pd.DataFrame) -> pd.DataFrame:
        df = df.copy()
        # Garder uniquement consommation >= 0
        df = df[df["consommation"] >= 0]

        # FIX: recalcul nb_jours ligne par ligne pour éviter les NaT broadcast
        if "nb_jours" in df.columns and "date_nouveau" in df.columns:
            mask = (df["nb_jours"].isna()) | (df["nb_jours"] <= 0)
            df.loc[mask, "nb_jours"] = (
                (df.loc[mask, "date_nouveau"] - df.loc[mask, "date_ancien"])
                .dt.days
            )

        if "code_releve" in df.columns:
            df["code_releve"] = df["code_releve"].fillna("N")

        if "adresse" in df.columns:
            df["adresse"] = df["adresse"].fillna("UNKNOWN")

        num_cols = df.select_dtypes(include=[np.number]).columns
        for col in num_cols:
            df[col] = df[col].fillna(df[col].median())

        self.logs.append("Missing values handled")
        return df

    # =========================================================
    # 3. DUPLICATES
    # =========================================================
    def _remove_duplicates(self, df: pd.DataFrame) -> pd.DataFrame:
        df = df.copy()
        subset = [c for c in ["client_id", "compteur_id", "date_ancien", "date_nouveau"] if c in df.columns]
        if not subset:
            return df

        priority = {"N": 1, "C": 2, "A": 3, "E": 4}
        if "code_releve" in df.columns:
            df["priority"] = df["code_releve"].map(priority).fillna(99)
            df = df.sort_values("priority")

        before = len(df)
        df = df.drop_duplicates(subset=subset, keep="first")
        self.logs.append(f"Duplicates removed: {before - len(df)}")
        return df.drop(columns=["priority"], errors="ignore")

    # =========================================================
    # 4. OUTLIERS
    # =========================================================
    def _handle_outliers(self, df: pd.DataFrame) -> pd.DataFrame:
        df = df.copy()
        df["is_anomaly"] = 0
        for client_id, g in df.groupby("client_id"):
            q1 = g["consommation"].quantile(0.25)
            q3 = g["consommation"].quantile(0.75)
            iqr = q3 - q1
            lower = q1 - 1.5 * iqr
            upper = q3 + 1.5 * iqr
            idx = g.index
            iqr_out = (g["consommation"] < lower) | (g["consommation"] > upper)
            median = g["consommation"].median()
            # Protection division par zéro si median == 0
            extreme = (g["consommation"] > (3 * median)) if median > 0 else pd.Series(False, index=idx)
            df.loc[idx, "is_anomaly"] = (iqr_out | extreme).astype(int)
        self.logs.append("Outlier detection completed")
        return df

    # =========================================================
    # 5. FEATURE ENGINEERING
    # =========================================================
    def _feature_engineering(self, df: pd.DataFrame) -> pd.DataFrame:
        df = df.copy()
        df["consommation"] = df["consommation"].clip(lower=0)
        df["consommation_log"] = np.log1p(df["consommation"])
        self.logs.append("Basic feature engineering done")
        return df