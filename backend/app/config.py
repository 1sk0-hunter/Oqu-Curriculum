"""Application configuration and repository path resolution."""

from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
DATA_DIR = REPO_ROOT / "data"
TUP_GOALS_PATH = DATA_DIR / "tup_goals_5grade.json"
DEFAULT_CSV_PATH = DATA_DIR / "synthetic_modo_5grade.csv"
SAMPLE_TASKS_PATH = DATA_DIR / "sample_tasks_10.json"

load_dotenv(REPO_ROOT / ".env")

GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()
FALLBACK_MODE: str = os.getenv("FALLBACK_MODE", "auto").strip().lower()
LLM_TIMEOUT_SEC: float = float(os.getenv("LLM_TIMEOUT_SEC", "2.5"))
BACKEND_PORT: int = int(os.getenv("BACKEND_PORT", "8000"))

BOOTSTRAP_ITERATIONS: int = 2000
BOOTSTRAP_SEED: int = 42
SMALL_SAMPLE_THRESHOLD: int = 15
DEFAULT_BASELINE_TOLERANCE: float = 5.0
DEFAULT_MASTERY_THRESHOLD: float = 60.0
REBALANCE_DIMINISHING_ALPHA: float = 0.75
REBALANCE_ALPHA_LOW: float = 0.4
REBALANCE_ALPHA_HIGH: float = 1.0
