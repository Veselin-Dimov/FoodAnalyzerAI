"""Тестове на JSON парсването, схемата и изчисляването на макронутриентите."""

import json
import pytest
from app.prompts import get_response_json_schema
from app.schemas import SchemaValidationError, parse_nutrition_response
from tests.conftest import SAMPLE_MODEL_JSON


def test_parse_valid_nutrition_json():
    result = parse_nutrition_response(
        SAMPLE_MODEL_JSON, model_used="gemini-2.5-flash", execution_mode="sync"
    )
    data = result.to_dict()
    assert data["dish_name"] == "Пилешко филе със свежи зеленчуци"
    assert data["model_used"] == "gemini-2.5-flash"
    assert data["execution_mode"] == "sync"
    assert len(data["ingredients"]) == 2
    assert data["totals"]["estimated_grams"] == 260.0
    assert data["totals"]["proteins_g"] == 50.5
    assert data["totals"]["fats_g"] == 6.0
    assert data["totals"]["carbs_g"] == 3.9
    # Калории по Атуотър: 4*50.5 + 9*6.0 + 4*3.9 = 202 + 54 + 15.6 = 271.6
    assert data["totals"]["estimated_kcal"] == 271.6


def test_strips_markdown_json_code_fences():
    fenced = f"```json\n{SAMPLE_MODEL_JSON}\n```"
    result = parse_nutrition_response(fenced)
    assert len(result.ingredients) == 2


def test_rejects_negative_grams_or_macros():
    bad_json = json.dumps(
        {
            "dish_name": "Тест",
            "ingredients": [
                {
                    "name": "Ябълка",
                    "estimated_grams": -50,
                    "proteins_g": 0.3,
                    "fats_g": 0.2,
                    "carbs_g": 14.0,
                }
            ],
        }
    )
    with pytest.raises(SchemaValidationError, match="отрицателно"):
        parse_nutrition_response(bad_json)


def test_rejects_missing_ingredients_list():
    with pytest.raises(SchemaValidationError, match="ingredients"):
        parse_nutrition_response('{"dish_name": "Само заглавие"}')


def test_rejects_malformed_json():
    with pytest.raises(SchemaValidationError, match="Невалиден JSON"):
        parse_nutrition_response("{broken json")


def test_schema_contains_allergens_list():
    ingredient_schema = get_response_json_schema()["properties"]["ingredients"]["items"]

    assert ingredient_schema["properties"]["allergens"]["type"] == "ARRAY"
    assert ingredient_schema["properties"]["allergens"]["items"]["type"] == "STRING"
    assert "allergens" in ingredient_schema["required"]


def test_parsed_ingredients_contain_allergens():
    model_json = json.dumps(
        {
            "dish_name": "Сандвич с яйце",
            "ingredients": [
                {"name": "Хляб", "estimated_grams": 60, "proteins_g": 5.4,
                 "fats_g": 2.4, "carbs_g": 27.0, "allergens": ["глутен"]},
                {"name": "Домат", "estimated_grams": 80, "proteins_g": 0.7,
                 "fats_g": 0.2, "carbs_g": 3.1, "allergens": []},
            ],
        },
        ensure_ascii=False,
    )

    ingredients = parse_nutrition_response(model_json).to_dict()["ingredients"]

    assert ingredients[0]["allergens"] == ["глутен"]
    assert ingredients[1]["allergens"] == []
