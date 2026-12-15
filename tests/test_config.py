"""Тестове на конфигурационния модул и зареждането на Gemini API ключа от средата."""

from app.config import AppConfig, DEFAULT_GEMINI_API_KEY, DEFAULT_GEMINI_MODEL


def test_api_key_is_read_from_environment(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "KEY_FROM_ENVIRONMENT")
    assert AppConfig().gemini_api_key == "KEY_FROM_ENVIRONMENT"

    monkeypatch.delenv("GEMINI_API_KEY")
    assert AppConfig().gemini_api_key == DEFAULT_GEMINI_API_KEY == ""


def test_resolve_model_accepts_known_and_rejects_unknown():
    cfg = AppConfig()
    assert cfg.resolve_model("gemini-2.5-pro") == "gemini-2.5-pro"
    assert cfg.resolve_model("  gemini-2.0-flash  ") == "gemini-2.0-flash"
    assert cfg.resolve_model("unknown-model-xyz") == DEFAULT_GEMINI_MODEL
    assert cfg.resolve_model(None) == DEFAULT_GEMINI_MODEL
    