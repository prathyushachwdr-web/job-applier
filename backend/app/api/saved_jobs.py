from fastapi import APIRouter
from pydantic import BaseModel

from app.db.models import SavedJob
from app.db.session import SessionLocal

router = APIRouter()


class SaveJobRequest(BaseModel):
    resume_id: int | None = None
    source: str
    company: str | None = None
    job_id: str
    title: str | None = None
    location: str | None = None
    commitment: str | None = None
    absolute_url: str | None = None
    match_score: int | None = 0
    matched_skills: list[str] | None = []


class UpdateJobStatusRequest(BaseModel):
    status: str
    notes: str | None = None


@router.post("/saved-jobs")
async def save_job(payload: SaveJobRequest):
    db = SessionLocal()
    try:
        existing_job = (
            db.query(SavedJob)
            .filter(
                SavedJob.resume_id == payload.resume_id,
                SavedJob.source == payload.source,
                SavedJob.job_id == str(payload.job_id),
            )
            .first()
        )

        if existing_job:
            return {
                "message": "Job already saved",
                "saved_job_id": existing_job.id,
            }

        saved_job = SavedJob(
            resume_id=payload.resume_id,
            source=payload.source,
            company=payload.company,
            job_id=str(payload.job_id),
            title=payload.title,
            location=payload.location,
            commitment=payload.commitment,
            absolute_url=payload.absolute_url,
            match_score=payload.match_score,
            matched_skills=", ".join(payload.matched_skills or []),
            status="Saved",
            notes="",
        )
        db.add(saved_job)
        db.commit()
        db.refresh(saved_job)

        return {
            "message": "Job saved successfully",
            "saved_job_id": saved_job.id,
        }
    finally:
        db.close()


@router.get("/saved-jobs")
async def list_saved_jobs():
    db = SessionLocal()
    try:
        jobs = db.query(SavedJob).all()

        return [
            {
                "id": job.id,
                "resume_id": job.resume_id,
                "source": job.source,
                "company": job.company,
                "job_id": job.job_id,
                "title": job.title,
                "location": job.location,
                "commitment": job.commitment,
                "absolute_url": job.absolute_url,
                "match_score": job.match_score,
                "matched_skills": job.matched_skills,
                "status": job.status,
                "notes": job.notes,
            }
            for job in jobs
        ]
    finally:
        db.close()


@router.put("/saved-jobs/{job_id}/status")
async def update_saved_job_status(job_id: int, payload: UpdateJobStatusRequest):
    db = SessionLocal()
    try:
        job = db.query(SavedJob).filter(SavedJob.id == job_id).first()

        if not job:
            return {"message": "Job not found"}

        job.status = payload.status
        job.notes = payload.notes or job.notes

        db.commit()
        db.refresh(job)

        return {
            "message": "Job status updated successfully",
            "job_id": job.id,
            "status": job.status,
            "notes": job.notes,
        }
    finally:
        db.close()


@router.delete("/saved-jobs/{job_id}")
async def delete_saved_job(job_id: int):
    db = SessionLocal()
    try:
        job = db.query(SavedJob).filter(SavedJob.id == job_id).first()

        if not job:
            return {"message": "Job not found"}

        db.delete(job)
        db.commit()

        return {"message": "Job deleted successfully"}
    finally:
        db.close()