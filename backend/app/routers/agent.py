from typing import Annotated

from fastapi import APIRouter, Depends, Path
from sqlalchemy.ext.asyncio import AsyncSession

from app.casework import agent
from app.casework.schemas import AgentInterview, AgentPlanRequest
from app.database import get_db
from app.models import User
from app.utils.security import require_admin

router = APIRouter(prefix="/agent", tags=["agent"])

PlanId = Annotated[str, Path(pattern=r"^[0-9a-f]{32}$")]


@router.post("/interview")
async def interview(
    body: AgentInterview, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    return await agent.interview(db, admin, body.messages)


@router.post("/plan")
async def plan(
    body: AgentPlanRequest, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    return await agent.build_plan(db, admin, body.messages, body.previous_plan_id, body.feedback)


@router.post("/plan/{plan_id}/apply")
async def apply(
    plan_id: PlanId, admin: User = Depends(require_admin), db: AsyncSession = Depends(get_db)
):
    return await agent.apply_plan(db, admin, plan_id)
