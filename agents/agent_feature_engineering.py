"""
agents/agent_feature_engineering.py
Création des features lag, rolling et encodage.
CORRECTIONS:
  - Nom du fichier corrigé (engineerign → engineering)
  - _create_encoding_features: indentation corrigée (était dans un bloc mal indenté)
  - Tri chronologique par client avant les lags (déjà présent, confirmé)
"""
import pandas as pd
import numpy as np


class FeatureEngineeringAgent:

    def __init__(self):
        self.logs = []

    def run(self, df: pd.DataFrame) -> pd.DataFrame:
        df = df.copy()
        df = self._create_lag_features(df)
        df = self._create_rolling_features(df)
        df = self._create_encoding_features(df)
        return df

    # =====================================================
    # LAG FEATURES
    # =====================================================
    def _create_lag_features(self, df: pd.DataFrame) -> pd.DataFrame:
        df = df.sort_values(["client_id", "date_ancien"])
        df["conso_lag_1"] = df.groupby("client_id")["consommation"].shift(1)
        df["conso_lag_12"] = df.groupby("client_id")["consommation"].shift(12)
        self.logs.append("Lag features created")
        return df

    # =====================================================
    # ROLLING FEATURES
    # =====================================================
    def _create_rolling_features(self, df: pd.DataFrame) -> pd.DataFrame:
        df["conso_mean_3m"] = (
            df.groupby("client_id")["consommation"]
            .transform(lambda x: x.shift(1).rolling(window=3, min_periods=1).mean())
        )
        df["conso_mean_12m"] = (
            df.groupby("client_id")["consommation"]
            .transform(lambda x: x.shift(1).rolling(window=12, min_periods=1).mean())
        )
        self.logs.append("Rolling features created")
        return df

    # =====================================================
    # ENCODING FEATURES  ← FIX: indentation corrigée
    # =====================================================
    def _create_encoding_features(self, df: pd.DataFrame) -> pd.DataFrame:
        code_map = {"N": 0, "E": 1, "A": 2, "C": 3}
        if "code_releve" in df.columns:
            df["code_releve_enc"] = (
                df["code_releve"]
                .astype(str)
                .str.upper()
                .map(code_map)
                .fillna(0)
                .astype(int)
            )
        self.logs.append("Code releve encoding created")
        return df