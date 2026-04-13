from fastapi import APIRouter, Query

from app.db.models import Resume
from app.db.session import SessionLocal
from app.services.sources.greenhouse import fetch_greenhouse_jobs
from app.services.sources.lever import fetch_lever_jobs

router = APIRouter()


def format_greenhouse_jobs(jobs, company_name=None):
    formatted_jobs = []

    for job in jobs:
        metadata = job.get("metadata", []) or []

        commitment = None
        meta_values = []

        for item in metadata:
            name = (item.get("name") or "").lower()
            value = item.get("value")

            if value:
                meta_values.append(str(value))

            if "commitment" in name or "employment" in name or "type" in name:
                commitment = value

        searchable_text = " ".join(
            [
                str(job.get("title") or ""),
                str(job.get("location", {}).get("name") or ""),
                str(commitment or ""),
                " ".join(meta_values),
            ]
        )

        formatted_job = {
            "source": "greenhouse",
            "company": company_name,
            "id": job.get("id"),
            "title": job.get("title"),
            "location": job.get("location", {}).get("name"),
            "commitment": commitment,
            "updated_at": job.get("updated_at"),
            "absolute_url": job.get("absolute_url"),
            "searchable_text": searchable_text,
        }
        formatted_jobs.append(formatted_job)

    return formatted_jobs


def format_lever_jobs(jobs, company_name=None):
    formatted_jobs = []

    for job in jobs:
        categories = job.get("categories", {}) or {}

        searchable_text = " ".join(
            [
                str(job.get("text") or ""),
                str(categories.get("location") or ""),
                str(categories.get("team") or ""),
                str(categories.get("commitment") or ""),
            ]
        )

        formatted_job = {
            "source": "lever",
            "company": company_name,
            "id": job.get("id"),
            "title": job.get("text"),
            "location": categories.get("location"),
            "team": categories.get("team"),
            "commitment": categories.get("commitment"),
            "updated_at": job.get("createdAt"),
            "absolute_url": job.get("hostedUrl"),
            "searchable_text": searchable_text,
        }
        formatted_jobs.append(formatted_job)

    return formatted_jobs


def filter_jobs(jobs, job_type=None, keyword=None, location=None):
    filtered_jobs = jobs

    if job_type:
        filtered_jobs = [
            job for job in filtered_jobs
            if (job.get("commitment") or "").lower() == job_type.lower()
        ]

    if keyword:
        filtered_jobs = [
            job for job in filtered_jobs
            if keyword.lower() in (job.get("title") or "").lower()
        ]

    if location:
        filtered_jobs = [
            job for job in filtered_jobs
            if location.lower() in (job.get("location") or "").lower()
        ]

    return filtered_jobs


def normalize_resume_skills(skills_text):
    if not skills_text:
        return []

    return [skill.strip() for skill in skills_text.split(",") if skill.strip()]


def calculate_detailed_match(job, resume_skills, keyword=None, location=None, job_type=None):
    title = (job.get("title") or "").lower()
    searchable_text = (job.get("searchable_text") or "").lower()
    job_location = (job.get("location") or "").lower()
    job_commitment = (job.get("commitment") or "").lower()

    score = 0
    matched_skills = []
    missing_skills = []

    # 1) Title match: 30 points
    title_bonus_keywords = [
        "data engineer",
        "data",
        "engineer",
        "python",
        "backend",
        "cloud",
        "etl",
    ]

    title_match_found = False
    for word in title_bonus_keywords:
        if word in title:
            title_match_found = True
            break

    if title_match_found:
        score += 30

    # 2) Resume skills overlap: 40 points
    if resume_skills:
        points_per_skill = 40 / max(len(resume_skills), 1)

        for skill in resume_skills:
            if skill.lower() in searchable_text:
                matched_skills.append(skill)
                score += points_per_skill
            else:
                missing_skills.append(skill)

    # 3) Keyword match: 15 points
    if keyword and keyword.lower() in searchable_text:
        score += 15

    # 4) Location fit: 10 points
    if location and location.lower() in job_location:
        score += 10

    # 5) Job type fit: 5 points
    if job_type and job_type.lower() == job_commitment:
        score += 5

    final_score = round(min(score, 100))

    if final_score >= 80:
        reason = "Strong overall match based on title, skills, and filters."
    elif final_score >= 60:
        reason = "Good match with useful overlap in skills and job intent."
    elif final_score >= 40:
        reason = "Moderate match. Some relevant overlap exists."
    else:
        reason = "Low match. Limited overlap with current resume profile."

    return {
        "match_percentage": final_score,
        "matched_skills": matched_skills,
        "missing_skills": missing_skills,
        "reason": reason,
    }


@router.get("/jobs/all/top10")
async def get_all_jobs_top10(
    job_type: str | None = Query(default=None),
    keyword: str | None = Query(default=None),
    location: str | None = Query(default=None),
):
    greenhouse_tokens = ["hubspot", "stripe", "airtable"]
    lever_companies = ["shopify", "netflix"]

    all_jobs = []

    for token in greenhouse_tokens:
        try:
            greenhouse_jobs = await fetch_greenhouse_jobs(token)
            formatted_greenhouse_jobs = format_greenhouse_jobs(greenhouse_jobs, token)
            all_jobs.extend(formatted_greenhouse_jobs)
        except Exception as e:
            print(f"Greenhouse error for {token}: {e}")

    for company in lever_companies:
        try:
            lever_jobs = await fetch_lever_jobs(company)
            formatted_lever_jobs = format_lever_jobs(lever_jobs, company)
            all_jobs.extend(formatted_lever_jobs)
        except Exception as e:
            print(f"Lever error for {company}: {e}")

    all_jobs = filter_jobs(
        all_jobs,
        job_type=job_type,
        keyword=keyword,
        location=location,
    )

    all_jobs = sorted(all_jobs, key=lambda job: job.get("title") or "")

    return {
        "job_type": job_type,
        "keyword": keyword,
        "location": location,
        "total_count": min(len(all_jobs), 10),
        "jobs": all_jobs[:10],
    }


@router.get("/jobs/match/{resume_id}")
async def match_jobs_with_resume(
    resume_id: int,
    job_type: str | None = Query(default=None),
    keyword: str | None = Query(default=None),
    location: str | None = Query(default=None),
):
    greenhouse_tokens = ["hubspot", "stripe", "airtable"]
    lever_companies = ["shopify", "netflix"]

    db = SessionLocal()
    try:
        resume = db.query(Resume).filter(Resume.id == resume_id).first()
    finally:
        db.close()

    if not resume:
        return {"message": "Resume not found", "jobs": []}

    resume_skills = normalize_resume_skills(resume.skills)

    all_jobs = []

    for token in greenhouse_tokens:
        try:
            greenhouse_jobs = await fetch_greenhouse_jobs(token)
            formatted_greenhouse_jobs = format_greenhouse_jobs(greenhouse_jobs, token)
            all_jobs.extend(formatted_greenhouse_jobs)
        except Exception as e:
            print(f"Greenhouse error for {token}: {e}")

    for company in lever_companies:
        try:
            lever_jobs = await fetch_lever_jobs(company)
            formatted_lever_jobs = format_lever_jobs(lever_jobs, company)
            all_jobs.extend(formatted_lever_jobs)
        except Exception as e:
            print(f"Lever error for {company}: {e}")

    filtered_jobs = filter_jobs(
        all_jobs,
        job_type=job_type,
        keyword=keyword,
        location=location,
    )

    matched_jobs = []

    for job in filtered_jobs:
        match_data = calculate_detailed_match(
            job=job,
            resume_skills=resume_skills,
            keyword=keyword,
            location=location,
            job_type=job_type,
        )

        matched_job = {
            **job,
            **match_data,
        }
        matched_jobs.append(matched_job)

    matched_jobs = sorted(
        matched_jobs,
        key=lambda job: job.get("match_percentage", 0),
        reverse=True,
    )

    return {
        "resume_id": resume_id,
        "resume_skills": resume_skills,
        "total_count": len(matched_jobs),
        "jobs": matched_jobs[:20],
    }