import os
import mysql.connector
from mysql.connector import Error
from dotenv import load_dotenv

# Charger les variables .env
load_dotenv()

# Configuration MySQL depuis .env
DB_CONFIG = {
    "host": os.getenv("DB_HOST"),
    "port": int(os.getenv("DB_PORT")),
    "user": os.getenv("DB_USER"),
    "password": os.getenv("DB_PASSWORD"),
    "database": os.getenv("DB_NAME")
}


def get_connection():
    """
    Créer une connexion MySQL
    """
    try:
        connection = mysql.connector.connect(
            host=DB_CONFIG["host"],
            port=DB_CONFIG["port"],
            user=DB_CONFIG["user"],
            password=DB_CONFIG["password"],
            database=DB_CONFIG["database"]
        )

        if connection.is_connected():
            print("Connexion MySQL réussie")
            return connection

    except Error as e:
        print(f"Erreur MySQL : {e}")
        return None


def close_connection(connection):
    """
    Fermer la connexion MySQL
    """
    if connection and connection.is_connected():
        connection.close()
        print("Connexion fermée")


# Test
if __name__ == "__main__":
    conn = get_connection()

    if conn:
        cursor = conn.cursor()
        cursor.execute("SELECT DATABASE();")

        result = cursor.fetchone()
        print("Base utilisée :", result)

        cursor.close()
        close_connection(conn)