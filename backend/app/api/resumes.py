from pathlib import Path

from docx import Document
from fastapi import APIRouter, File, HTTPException, UploadFile
from pypdf import PdfReader

from app.db.models import Resume
from app.db.session import SessionLocal

router = APIRouter()

UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(exist_ok=True)

COMMON_SKILLS = [
    "Python",
    "SQL",
    "Java",
    "JavaScript",
    "TypeScript",
    "React",
    "Next.js",
    "FastAPI",
    "Flask",
    "Django",
    "AWS",
    "Azure",
    "GCP",
    "Docker",
    "Kubernetes",
    "Airflow",
    "Spark",
    "PySpark",
    "Databricks",
    "Snowflake",
    "dbt",
    "Kafka",
    "PostgreSQL",
    "MySQL",
    "MongoDB",
    "Pandas",
    "NumPy",
    "Scikit-learn",
    "TensorFlow",
    "PyTorch",
    "Git",
    "CI/CD",
    "REST API",
    "GraphQL",
    "Linux",
    "Terraform",
    "BigQuery",
    "Redshift",
]


def extract_text_from_pdf(file_path: Path) -> str:
    reader = PdfReader(str(file_path))
    text = ""

    for page in reader.pages:
        page_text = page.extract_text()
        if page_text:
            text += page_text + "\n"

    return text.strip()


def extract_text_from_docx(file_path: Path) -> str:
    doc = Document(str(file_path))
    text = "\n".join([para.text for para in doc.paragraphs])
    return text.strip()


def extract_resume_text(file_path: Path) -> str:
    suffix = file_path.suffix.lower()

    if suffix == ".pdf":
        return extract_text_from_pdf(file_path)
    if suffix == ".docx":
        return extract_text_from_docx(file_path)

    raise HTTPException(
        status_code=400,
        detail="Only PDF and DOCX files are supported."
    )


def extract_skills_from_text(text: str) -> list[str]:
    lower_text = text.lower()
    found_skills = []

    for skill in COMMON_SKILLS:
        if skill.lower() in lower_text:
            found_skills.append(skill)

    return found_skills


@router.post("/resumes/upload")
async def upload_resume(file: UploadFile = File(...)):
    safe_filename = (file.filename or "resume.docx").replace(" ", "_")
    file_path = UPLOAD_DIR / safe_filename

    with open(file_path, "wb") as f:
        content = await file.read()
        f.write(content)

    extracted_text = extract_resume_text(file_path)
    skills = extract_skills_from_text(extracted_text)
    skills_string = ", ".join(skills)

    db = SessionLocal()
    try:
        resume = Resume(
            filename=safe_filename,
            file_path=str(file_path),
            extracted_text=extracted_text,
            skills=skills_string,
        )
        db.add(resume)
        db.commit()
        db.refresh(resume)

        resume_id = resume.id
    finally:
        db.close()

    return {
        "message": "Resume uploaded successfully",
        "filename": safe_filename,
        "saved_path": str(file_path),
        "text_preview": extracted_text[:1000],
        "skills": skills,
        "resume_id": resume_id,
    }


@router.get("/resumes")
async def list_resumes():
    db = SessionLocal()
    try:
        resumes = db.query(Resume).all()

        return [
            {
                "id": resume.id,
                "filename": resume.filename,
                "file_path": resume.file_path,
                "skills": resume.skills,
                "text_preview": (resume.extracted_text[:300] if resume.extracted_text else ""),
            }
            for resume in resumes
        ]
    finally:
        db.close()


@router.get("/resumes/parse/{filename}")
async def parse_resume(filename: str):
    file_path = UPLOAD_DIR / filename

    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")

    extracted_text = extract_resume_text(file_path)

    return {
        "filename": filename,
        "text_preview": extracted_text[:2000],
        "text_length": len(extracted_text),
    }


@router.get("/resumes/skills/{filename}")
async def get_resume_skills(filename: str):
    file_path = UPLOAD_DIR / filename

    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")

    extracted_text = extract_resume_text(file_path)
    skills = extract_skills_from_text(extracted_text)

    return {
        "filename": filename,
        "skills": skills,
        "skill_count": len(skills),
    }