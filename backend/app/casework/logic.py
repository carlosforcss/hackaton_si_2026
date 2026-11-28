"""Evaluator for the JSONLogic subset used by `when` conditions in definitions.

Supported: var, ==, !=, ===, !==, !, !!, and, or, >, >=, <, <=, in. Anything
else raises ValueError so an unsupported condition is rejected when a definition
is saved instead of silently evaluating to false at runtime.
"""

from typing import Any

_COMPARE = {
    ">": lambda a, b: a > b,
    ">=": lambda a, b: a >= b,
    "<": lambda a, b: a < b,
    "<=": lambda a, b: a <= b,
}


def _truthy(value: Any) -> bool:
    return bool(value)


def evaluate(rule: Any, data: dict) -> Any:
    if not isinstance(rule, dict):
        return rule
    if len(rule) != 1:
        raise ValueError("A JSONLogic rule must have exactly one operator")
    op, raw_args = next(iter(rule.items()))
    args = raw_args if isinstance(raw_args, list) else [raw_args]

    if op == "var":
        name = args[0]
        default = args[1] if len(args) > 1 else None
        value = data.get(name) if isinstance(name, str) else None
        return default if value is None else value

    values = [evaluate(arg, data) for arg in args]
    if op in ("==", "==="):
        return values[0] == values[1]
    if op in ("!=", "!=="):
        return values[0] != values[1]
    if op == "!":
        return not _truthy(values[0])
    if op == "!!":
        return _truthy(values[0])
    if op == "and":
        return all(_truthy(v) for v in values)
    if op == "or":
        return any(_truthy(v) for v in values)
    if op in _COMPARE:
        try:
            return _COMPARE[op](values[0], values[1])
        except TypeError:
            return False
    if op == "in":
        return values[0] in values[1] if isinstance(values[1], (list, str)) else False
    raise ValueError(f"Unsupported JSONLogic operator: {op}")


def check_supported(rule: Any) -> None:
    """Raises ValueError if the rule uses an unsupported operator or shape."""
    evaluate(rule, {})
