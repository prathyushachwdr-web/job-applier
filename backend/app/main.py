from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.jobs import router as jobs_router
from app.api.resumes import router as resumes_router
from app.api.saved_jobs import router as saved_jobs_router
from app.api.application_prep import router as application_prep_router
from app.db.models import Base
from app.db.session import engine

Base.metadata.create_all(bind=engine)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(jobs_router)
app.include_router(resumes_router)
app.include_router(saved_jobs_router)
app.include_router(application_prep_router)


@app.get("/")
def home():
    return {"message": "Job Applier Backend is running"}


@app.get("/health")
def health():
    return {"status": "ok"}