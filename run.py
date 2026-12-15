"""
Входна точка за стартиране на уеб приложението FoodAnalyzerAI.
"""

from __future__ import annotations
import os

from dotenv import load_dotenv

from app import create_app


# Зарежда файла .env преди create_app(), за да прочете AppConfig ключа GEMINI_API_KEY.
load_dotenv()

app = create_app()

if __name__ == "__main__":
    port = int(os.getenv("PORT", "5050"))
    app.run(host="127.0.0.1", port=port, debug=True)
