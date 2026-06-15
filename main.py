"""
main.py — SRM Kénitra · API FastAPI
Démarrage : uvicorn main:app --reload --port 8000
"""
import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.routers.clients    import router as clients_router
from backend.routers.quartiers  import router as quartiers_router
from backend.routers.ai         import router as ai_router
from backend.routers.dashboard  import router as dashboard_router

# ─── App ────────────────────────────────────────────────────
app = FastAPI(
    title="SRM Kénitra — Système Intelligent de Prévision Électrique",
    description=(
        "API FastAPI pour la prédiction de consommation électrique des clients "
        "de la SRM Kénitra. Alimentée par des modèles ML (LightGBM, XGBoost, "
        "RandomForest, Ridge) entraînés sur les données historiques MySQL."
    ),
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

# ─── CORS ───────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:5173",
        os.getenv("FRONTEND_URL", "http://localhost:3000"),
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Routers ────────────────────────────────────────────────
app.include_router(dashboard_router)
app.include_router(clients_router)
app.include_router(quartiers_router)
app.include_router(ai_router)


# ─── Health check ───────────────────────────────────────────
@app.get("/", tags=["Health"])
def root():
    return {
        "service": "SRM Kénitra — API Intelligence Artificielle",
        "version": "1.0.0",
        "status":  "running",
        "docs":    "/docs",
    }


@app.get("/health", tags=["Health"])
def health():
    from backend.config.database import get_connection, close_connection
    conn = get_connection()
    db_ok = conn is not None
    if conn:
        close_connection(conn)
    return {
        "api":      "ok",
        "database": "ok" if db_ok else "unavailable",
    }