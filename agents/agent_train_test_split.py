import os
import pandas as pd

from sklearn.model_selection import TimeSeriesSplit


class DataSplittingAgent:

    def __init__(
        self,
        output_dir="dataset/splits"
    ):

        self.output_dir = output_dir

        self.logs = []

        os.makedirs(
            self.output_dir,
            exist_ok=True
        )

    # =====================================================
    # MAIN
    # =====================================================

    def run(self, df):

        df = df.copy()

        # ordre chronologique obligatoire
        df["date_ancien"] = pd.to_datetime(
            df["date_ancien"],
            errors="coerce"
        )

        df = df.sort_values(
            "date_ancien"
        ).reset_index(drop=True)

        # =================================================
        # SPLIT CHRONOLOGIQUE
        # =================================================

        train_df, valid_df, test_df = (
            self._chronological_split(df)
        )

        # =================================================
        # EXPORT
        # =================================================

        train_df.to_csv(
            f"{self.output_dir}/train.csv",
            index=False,
            encoding="utf-8-sig"
        )

        valid_df.to_csv(
            f"{self.output_dir}/validation.csv",
            index=False,
            encoding="utf-8-sig"
        )

        test_df.to_csv(
            f"{self.output_dir}/test.csv",
            index=False,
            encoding="utf-8-sig"
        )

        # =================================================
        # TIME SERIES CV
        # =================================================

        cv_folds = self._time_series_cv(
            train_df
        )

        self.logs.append(
            f"Train size: {len(train_df)}"
        )

        self.logs.append(
            f"Validation size: {len(valid_df)}"
        )

        self.logs.append(
            f"Test size: {len(test_df)}"
        )

        return {
            "train": train_df,
            "validation": valid_df,
            "test": test_df,
            "cv_folds": cv_folds
        }

    # =====================================================
    # CHRONOLOGICAL SPLIT
    # =====================================================

    def _chronological_split(self, df):

        unique_months = (
            df["date_ancien"]
            .dt.to_period("M")
            .unique()
        )

        unique_months = sorted(unique_months)

        total_months = len(unique_months)

        # 70% train
        train_end = int(total_months * 0.70)

        # 15% validation
        valid_end = int(total_months * 0.85)

        train_months = unique_months[:train_end]

        valid_months = unique_months[
            train_end:valid_end
        ]

        test_months = unique_months[
            valid_end:
        ]

        train_df = df[
            df["date_ancien"]
            .dt.to_period("M")
            .isin(train_months)
        ]

        valid_df = df[
            df["date_ancien"]
            .dt.to_period("M")
            .isin(valid_months)
        ]

        test_df = df[
            df["date_ancien"]
            .dt.to_period("M")
            .isin(test_months)
        ]

        self.logs.append(
            "Chronological split completed"
        )

        return (
            train_df,
            valid_df,
            test_df
        )

    # =====================================================
    # TIME SERIES CROSS VALIDATION
    # =====================================================

    def _time_series_cv(self, train_df):

        train_df = train_df.sort_values(
            "date_ancien"
        ).reset_index(drop=True)

        tscv = TimeSeriesSplit(
            n_splits=5
        )

        folds = []

        fold_number = 1

        for train_index, valid_index in tscv.split(train_df):

            fold_train = train_df.iloc[
                train_index
            ]

            fold_valid = train_df.iloc[
                valid_index
            ]

            folds.append({
                "fold": fold_number,
                "train_index": train_index,
                "valid_index": valid_index,
                "train_data": fold_train,
                "valid_data": fold_valid
            })

            self.logs.append(
                f"Fold {fold_number}: "
                f"train={len(fold_train)} "
                f"valid={len(fold_valid)}"
            )

            fold_number += 1

        return folds