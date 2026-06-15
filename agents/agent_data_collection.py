"""
agents/agent_data_collection.py
Collecte des données historiques, météo, jours fériés et Ramadan.
CORRECTIONS:
  - Ajout de la gestion d'erreur sur os.makedirs dans export_dataset
  - Protection contre les dates nulles améliorée
"""
import json
import os
from datetime import datetime

import pandas as pd
import requests

from backend.config.database import close_connection, get_connection

# ============================================================
# CONFIG
# ============================================================
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOLIDAYS_FILE = os.path.join(BASE_DIR, "json", "holidays_2026.json")
OPEN_METEO_URL = "https://archive-api.open-meteo.com/v1/archive"
LATITUDE = 34.0209
LONGITUDE = -6.8416


# ============================================================
# MYSQL
# ============================================================
def load_clients_history():
    query = """
    SELECT
        f.client_id,
        c.nom AS client_nom,
        c.adresse,
        f.tarif AS tarif_client,
        f.type_tarif AS type_tarif_client,
        f.compteur_id,
        cp.numero_compteur,
        r.ancien_index,
        r.nouvel_index,
        r.date_ancien,
        r.date_nouveau,
        f.nb_jours,
        f.consommation,
        f.code_releve,
        f.total_ht,
        MONTH(r.date_ancien) AS mois,
        YEAR(r.date_ancien) AS annee
    FROM factures f
    JOIN clients c ON c.id = f.client_id
    JOIN compteurs cp ON cp.id = f.compteur_id
    JOIN releves r ON r.facture_id = f.id
    WHERE f.consommation IS NOT NULL
      AND f.nb_jours > 0
    ORDER BY f.client_id, r.date_ancien;
    """
    conn = get_connection()
    if not conn:
        return pd.DataFrame()
    try:
        return pd.read_sql(query, conn)
    finally:
        close_connection(conn)


# ============================================================
# METEO
# ============================================================
def fetch_weather_data(start_date: str, end_date: str) -> pd.DataFrame:
    params = {
        "latitude": LATITUDE,
        "longitude": LONGITUDE,
        "start_date": start_date,
        "end_date": end_date,
        "daily": [
            "temperature_2m_max",
            "temperature_2m_min",
            "temperature_2m_mean",
            "relative_humidity_2m_mean",
            "precipitation_sum",
            "wind_speed_10m_max",
            "shortwave_radiation_sum",
        ],
        "timezone": "Africa/Casablanca",
    }
    try:
        r = requests.get(OPEN_METEO_URL, params=params, timeout=15)
        if r.status_code != 200:
            print(f"[Météo] HTTP {r.status_code}")
            return pd.DataFrame()
        data = r.json().get("daily", {})
        return pd.DataFrame({
            "date": data.get("time", []),
            "temp_max": data.get("temperature_2m_max", []),
            "temp_min": data.get("temperature_2m_min", []),
            "temp_mean": data.get("temperature_2m_mean", []),
            "humidity": data.get("relative_humidity_2m_mean", []),
            "precipitation": data.get("precipitation_sum", []),
            "wind_speed": data.get("wind_speed_10m_max", []),
            "solar_radiation": data.get("shortwave_radiation_sum", []),
        })
    except Exception as e:
        print(f"[Météo] Erreur: {e}")
        return pd.DataFrame()


# ============================================================
# HOLIDAYS (CIVIL ONLY)
# ============================================================
MONTH_MAP_FR = {
    "janv": 1, "janvier": 1,
    "févr": 2, "fevr": 2, "février": 2,
    "mars": 3,
    "avr": 4, "avril": 4,
    "mai": 5,
    "juin": 6,
    "juil": 7, "juillet": 7,
    "août": 8, "aout": 8,
    "sept": 9, "septembre": 9,
    "oct": 10, "octobre": 10,
    "nov": 11, "novembre": 11,
    "déc": 12, "dec": 12, "décembre": 12,
}


def load_holidays(years: list) -> list:
    if not os.path.exists(HOLIDAYS_FILE):
        print(f"[Holidays] Fichier introuvable: {HOLIDAYS_FILE}")
        return []
    with open(HOLIDAYS_FILE, "r", encoding="utf-8") as f:
        holidays = json.load(f)
    expanded = []
    for h in holidays:
        if h.get("etat") != "Civil":
            continue
        raw_date = h.get("date")
        if not raw_date:
            continue
        parts = raw_date.lower().replace(".", "").split()
        if len(parts) != 2:
            continue
        try:
            day = int(parts[0])
            month = MONTH_MAP_FR.get(parts[1])
            if not month:
                continue
            for year in years:
                expanded.append({
                    "date": datetime(year, month, day).strftime("%Y-%m-%d"),
                    "title": h.get("title"),
                    "etat": h.get("etat"),
                    "days": h.get("days"),
                })
        except Exception:
            continue
    return expanded


# ============================================================
# RAMADAN (API ALADHAN)
# ============================================================
def fetch_ramadan_dates(start_year: int, end_year: int) -> list:
    """Retourne la liste des mois civils (YYYY-MM) contenant du Ramadan."""
    ramadan_months = set()
    for year in range(start_year, end_year + 1):
        for month in range(1, 13):
            url = f"https://api.aladhan.com/v1/gToHCalendar/{month}/{year}"
            try:
                r = requests.get(url, timeout=10)
                if r.status_code != 200:
                    continue
                for day_info in r.json().get("data", []):
                    hijri_month = day_info.get("hijri", {}).get("month", {})
                    if hijri_month.get("number") == 9:
                        ramadan_months.add(f"{year}-{str(month).zfill(2)}")
                        break
            except Exception as e:
                print(f"[AlAdhan] Erreur {month}/{year}: {e}")
    return sorted(ramadan_months)


# ============================================================
# SEASON
# ============================================================
def get_season(m):
    if pd.isna(m):
        return None
    if m in [12, 1, 2]:
        return "hiver"
    if m in [3, 4, 5]:
        return "printemps"
    if m in [6, 7, 8]:
        return "ete"
    return "automne"


# ============================================================
# WEEKEND COUNT
# ============================================================
def weekend_count_in_month(date):
    if pd.isna(date):
        return 0
    start = date.replace(day=1)
    end = start + pd.offsets.MonthEnd(1)
    days = pd.date_range(start=start, end=end)
    return int(days.weekday.isin([5, 6]).sum())


# ============================================================
# CALENDAR FEATURES
# ============================================================
def add_calendar_features(df: pd.DataFrame, holidays: list, ramadan_months: list) -> pd.DataFrame:
    df = df.copy()
    df["date_ancien"] = pd.to_datetime(df["date_ancien"], errors="coerce")
    df["date"] = df["date_ancien"].dt.strftime("%Y-%m-%d")
    df["line_year_month"] = df["date_ancien"].dt.strftime("%Y-%m")
    df["is_ramadan"] = df["line_year_month"].isin(ramadan_months).astype(int)
    df = df.drop(columns=["line_year_month"])

    # Holidays per month
    holidays_df = pd.DataFrame(holidays) if holidays else pd.DataFrame(columns=["date", "title", "etat", "days"])
    if not holidays_df.empty:
        holidays_df["date"] = pd.to_datetime(holidays_df["date"], errors="coerce")
        holidays_df["year_month"] = holidays_df["date"].dt.strftime("%Y-%m")
        holiday_count_map = holidays_df.groupby("year_month").size().to_dict()
    else:
        holiday_count_map = {}

    df["year_month"] = df["date_ancien"].dt.strftime("%Y-%m")
    df["holiday_count_in_month"] = df["year_month"].map(holiday_count_map).fillna(0).astype(int)
    df = df.drop(columns=["year_month"])

    # Season & weekends
    df["season"] = df["date_ancien"].dt.month.apply(get_season)
    df["weekend_count_in_month"] = df["date_ancien"].apply(weekend_count_in_month)

    return df


# ============================================================
# WEATHER MERGE
# ============================================================
def merge_weather(df: pd.DataFrame, weather_df: pd.DataFrame) -> pd.DataFrame:
    if weather_df.empty:
        print("[Météo] Données vides, fusion ignorée.")
        return df
    weather_df = weather_df.copy()
    weather_df["date"] = pd.to_datetime(weather_df["date"]).dt.strftime("%Y-%m-%d")
    return df.merge(weather_df, on="date", how="left")


# ============================================================
# EXPORT
# ============================================================
def export_dataset(df: pd.DataFrame, path: str = "dataset/client_energy_dataset.csv"):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    df.to_csv(path, index=False, encoding="utf-8-sig")
    print(f"[Export] Dataset exporté: {path}")


# ============================================================
# PIPELINE
# ============================================================
def run_pipeline() -> pd.DataFrame:
    print("[Pipeline] Chargement historique MySQL...")
    df = load_clients_history()
    if df.empty:
        print("[Pipeline] Historique vide. Arrêt.")
        return pd.DataFrame()

    df["date_ancien"] = pd.to_datetime(df["date_ancien"], errors="coerce")
    df = df.dropna(subset=["date_ancien"])

    min_date = df["date_ancien"].min()
    max_date = df["date_ancien"].max()
    years = list(range(min_date.year, max_date.year + 1))

    print(f"[Pipeline] Collecte météo: {min_date.date()} → {max_date.date()}")
    weather = fetch_weather_data(min_date.strftime("%Y-%m-%d"), max_date.strftime("%Y-%m-%d"))

    print("[Pipeline] Chargement jours fériés...")
    holidays = load_holidays(years)

    print("[Pipeline] Chargement Ramadan (AlAdhan)...")
    ramadan_months = fetch_ramadan_dates(min_date.year, max_date.year)
    print(f"[Pipeline] Mois Ramadan: {ramadan_months}")

    print("[Pipeline] Features calendrier...")
    df = add_calendar_features(df, holidays, ramadan_months)

    print("[Pipeline] Fusion météo...")
    final_df = merge_weather(df, weather)

    print("[Pipeline] Export CSV...")
    export_dataset(final_df)

    return final_df