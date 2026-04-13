from sqlalchemy import Column, Integer, String, Text
from app.db.session import Base


class Resume(Base):
    __tablename__ = "resumes"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String, nullable=False)
    file_path = Column(String, nullable=False)
    extracted_text = Column(Text, nullable=True)
    skills = Column(Text, nullable=True)


class SavedJob(Base):
    __tablename__ = "saved_jobs"

    id = Column(Integer, primary_key=True, index=True)
    resume_id = Column(Integer, nullable=True)
    source = Column(String, nullable=False)
    company = Column(String, nullable=True)
    job_id = Column(String, nullable=False)
    title = Column(String, nullable=True)
    location = Column(String, nullable=True)
    commitment = Column(String, nullable=True)
    absolute_url = Column(String, nullable=True)
    match_score = Column(Integer, nullable=True)
    matched_skills = Column(Text, nullable=True)
    status = Column(String, nullable=False, default="Saved")
    notes = Column(Text, nullable=True)