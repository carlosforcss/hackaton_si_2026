from app.errors import ApiError
from app.models import User


def forbidden() -> ApiError:
    return ApiError(403, "case.forbidden", "You cannot perform this action on this case")


def is_case_owner(user: User, case: dict) -> bool:
    return bool(user.is_admin) or case["manager_user_id"] == user.id


def can_act_on_step(user: User, case: dict, step: dict) -> bool:
    """Entity administrators, the case manager, the step's assignee user, or a user
    holding the step's assignee or reviewer role."""
    if is_case_owner(user, case) or step.get("assignee_user_id") == user.id:
        return True
    roles = set(user.roles or [])
    return bool({step.get("assignee_role"), step.get("reviewer_role")} & roles)


def can_work_on_case(user: User, case: dict, steps: list[dict]) -> bool:
    """Administrators, the manager, or anyone whose role appears on a step of the case."""
    if is_case_owner(user, case):
        return True
    return any(can_act_on_step(user, case, step) for step in steps)
