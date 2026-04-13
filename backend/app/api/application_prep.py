from fastapi import APIRouter, HTTPException

from app.db.models import Resume, SavedJob
from app.db.session import SessionLocal

router = APIRouter()


def build_tailored_summary(resume_skills: list[str], job_title: str, company: str) -> str:
    top_skills = ", ".join(resume_skills[:5]) if resume_skills else "relevant technical skills"
    return (
        f"Data-focused professional with experience in {top_skills}, "
        f"interested in contributing to {company or 'the company'} as a {job_title or 'target role'}. "
        f"Strong background in building scalable solutions, working with structured data, "
        f"and delivering reliable results in technical environments."
    )


def build_cover_letter(job_title: str, company: str, summary: str) -> str:
    return (
        f"Dear Hiring Team,\n\n"
        f"I am excited to apply for the {job_title or 'position'} role at {company or 'your company'}. "
        f"{summary}\n\n"
        f"I believe my background aligns well with the responsibilities of this role, and I would welcome "
        f"the opportunity to contribute to your team.\n\n"
        f"Thank you for your time and consideration.\n"
    )


def build_application_answers(job_title: str, company: str, resume_skills: list[str]) -> dict:
    skills_text = ", ".join(resume_skills[:6]) if resume_skills else "relevant technical skills"

    return {
        "why_this_role": (
            f"I am interested in the {job_title or 'role'} because it aligns with my experience "
            f"and interest in solving real business problems through technology."
        ),
        "why_this_company": (
            f"I am interested in {company or 'this company'} because it offers an opportunity to contribute "
            f"to meaningful work while continuing to grow my technical skills."
        ),
        "relevant_experience": (
            f"My background includes hands-on experience with {skills_text}, along with work on projects "
            f"that involved data processing, application development, and problem solving."
        ),
        "strengths": (
            f"My strengths include adaptability, technical problem solving, and working with tools such as {skills_text}."
        ),
    }


@router.get("/application-prep/{saved_job_id}")
async def prepare_application(saved_job_id: int):
    db = SessionLocal()
    try:
        saved_job = db.query(SavedJob).filter(SavedJob.id == saved_job_id).first()

        if not saved_job:
            raise HTTPException(status_code=404, detail="Saved job not found")

        resume = None
        if saved_job.resume_id:
            resume = db.query(Resume).filter(Resume.id == saved_job.resume_id).first()

        resume_skills = []
        if resume and resume.skills:
            resume_skills = [skill.strip() for skill in resume.skills.split(",") if skill.strip()]

        job_title = saved_job.title or "Target Role"
        company = saved_job.company or "Company"

        tailored_summary = build_tailored_summary(resume_skills, job_title, company)
        cover_letter = build_cover_letter(job_title, company, tailored_summary)
        answers = build_application_answers(job_title, company, resume_skills)

        highlighted_skills = resume_skills[:8]

        return {
            "saved_job_id": saved_job.id,
            "job_title": job_title,
            "company": company,
            "location": saved_job.location,
            "job_link": saved_job.absolute_url,
            "tailored_summary": tailored_summary,
            "highlighted_skills": highlighted_skills,
            "cover_letter": cover_letter,
            "application_answers": answers,
        }
    finally:
        db.close()