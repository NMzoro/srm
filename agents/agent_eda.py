import os
import matplotlib.pyplot as plt
import seaborn as sns
import pandas as pd


class EDAAgent:

    def __init__(self,
                 output_dir="eda_reports"):

        self.output_dir = output_dir

        os.makedirs(
            self.output_dir,
            exist_ok=True
        )

    def run(self, df):

        self.consumption_distribution(df)

        self.monthly_timeseries(df)

        self.season_boxplot(df)

        self.ramadan_analysis(df)

        self.temperature_correlation(df)

        self.top20_clients(df)

        self.correlation_matrix(df)

        print("EDA terminé")

    def consumption_distribution(self, df):

        plt.figure(figsize=(10,5))

        sns.histplot(
            df["consommation"],
            bins=50
        )

        plt.savefig(
            f"{self.output_dir}/consumption_distribution.png"
        )

        plt.close()
    
    def monthly_timeseries(self, df):

        monthly = (
            df.groupby(
                pd.Grouper(
                    key="date_ancien",
                    freq="ME"
                )
            )["consommation"]
            .sum()
        )

        plt.figure(figsize=(14,6))

        monthly.plot()

        plt.title(
            "Consommation mensuelle totale"
        )

        plt.savefig(
            f"{self.output_dir}/monthly_consumption.png"
        )

        plt.close()
    
    def heatmap_month_year(self, df):

        pivot = pd.pivot_table(
            df,
            values="consommation",
            index="annee",
            columns="mois",
            aggfunc="mean"
        )

        plt.figure(figsize=(12,6))

        sns.heatmap(
            pivot,
            annot=True
        )

        plt.savefig(
            f"{self.output_dir}/heatmap_month_year.png"
        )

        plt.close()
    def season_boxplot(self, df):

        plt.figure(figsize=(10,5))

        sns.boxplot(
            x="season",
            y="consommation",
            data=df
        )

        plt.savefig(
            f"{self.output_dir}/season_boxplot.png"
        )

        plt.close()

    def ramadan_analysis(self, df):

        plt.figure(figsize=(8,5))

        sns.boxplot(
            x="is_ramadan",
            y="consommation",
            data=df
        )

        plt.savefig(
            f"{self.output_dir}/ramadan_effect.png"
        )

        plt.close()
    

    def temperature_correlation(self, df):

        plt.figure(figsize=(8,5))

        sns.regplot(
            x="temp_mean",
            y="consommation",
            data=df
        )

        plt.savefig(
            f"{self.output_dir}/temp_vs_consumption.png"
        )

        plt.close()
    
    def top20_clients(self, df):

        top20 = (
            df.groupby("client_id")
            ["consommation"]
            .sum()
            .sort_values(
                ascending=False
            )
            .head(20)
        )

        plt.figure(figsize=(14,6))

        top20.plot(kind="bar")

        plt.savefig(
            f"{self.output_dir}/top20_clients.png"
        )

        plt.close()
    
    def correlation_matrix(self, df):

        numeric_df = df.select_dtypes(
            include=["number"]
        )

        corr = numeric_df.corr()

        plt.figure(figsize=(16,10))

        sns.heatmap(
            corr,
            cmap="coolwarm",
            center=0
        )

        plt.savefig(
            f"{self.output_dir}/correlation_matrix.png"
        )

        plt.close()