import pytest

from app.casework.fields import InvalidFieldValue, coerce, normalize_name
from app.casework.logic import check_supported, evaluate


def test_conditions_evaluate_against_attributes():
    rule = {"==": [{"var": "servicio_especializado"}, True]}
    assert evaluate(rule, {"servicio_especializado": True}) is True
    assert evaluate(rule, {}) is False
    both = {"and": [{">": [{"var": "monto"}, 100]}, {"in": [{"var": "destino"}, ["a", "b"]]}]}
    assert evaluate(both, {"monto": 200, "destino": "a"}) is True
    assert evaluate(both, {"monto": 50, "destino": "a"}) is False


def test_unsupported_conditions_are_rejected_up_front():
    with pytest.raises(ValueError):
        check_supported({"map": [[1], {"var": ""}]})


def test_field_values_are_normalized_by_type():
    assert coerce({"type": "rfc"}, " tno 150301 ab1 ") == "TNO150301AB1"
    assert coerce({"type": "email"}, " A@B.co ") == "a@b.co"
    assert normalize_name("Tortillería  La Norteña, S.A. de C.V.") == "TORTILLERIA LA NORTENA SA DE CV"
    for field, value in (
        ({"type": "rfc"}, "ABC"),
        ({"type": "integer"}, True),
        ({"type": "enum", "options": ["a"]}, "b"),
        ({"type": "date"}, "31/12/2026"),
        ({"type": "clabe"}, "123"),
    ):
        with pytest.raises(InvalidFieldValue):
            coerce(field, value)
