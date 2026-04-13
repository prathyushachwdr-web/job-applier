"use client";

import { useMemo, useState } from "react";

// ── Types ────────────────────────────────────────────────────────────────────

type Job = {
  source: string;
  company?: string;
  id: string | number;
  title?: string;
  location?: string;
  commitment?: string;
  absolute_url?: string;
  match_percentage?: number;
  matched_skills?: string[];
  missing_skills?: string[];
  reason?: string;
};

// Mirrors COMMON_SKILLS in app/routers/resumes.py exactly
// Used to calculate coverage % and show users which skills were not detected
const KNOWN_SKILLS = [
  "Python", "SQL", "Java", "JavaScript", "TypeScript", "React", "Next.js", "FastAPI",
  "Flask", "Django", "AWS", "Azure", "GCP", "Docker", "Kubernetes", "Airflow", "Spark",
  "PySpark", "Databricks", "Snowflake", "dbt", "Kafka", "PostgreSQL", "MySQL", "MongoDB",
  "Pandas", "NumPy", "Scikit-learn", "TensorFlow", "PyTorch", "Git", "CI/CD", "REST API",
  "GraphQL", "Linux", "Terraform", "BigQuery", "Redshift",
];

// ── Component ─────────────────────────────────────────────────────────────────

export default function Home() {
  // Search state
  const [keyword, setKeyword] = useState("");
  const [location, setLocation] = useState("");
  const [jobType, setJobType] = useState("");
  const [sortBy, setSortBy] = useState("highest-match");

  // Jobs state
  const [jobs, setJobs] = useState<Job[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);

  // Resume state — mirrors POST /resumes/upload response shape exactly
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [uploadedFilename, setUploadedFilename] = useState("");   // data.filename
  const [savedPath, setSavedPath] = useState("");   // data.saved_path
  const [resumePreview, setResumePreview] = useState("");   // data.text_preview (≤1000 chars, truncated server-side)
  const [resumeSkills, setResumeSkills] = useState<string[]>([]); // data.skills → string[]
  const [resumeId, setResumeId] = useState<number | null>(null); // data.resume_id
  const [uploadStatus, setUploadStatus] = useState<"idle" | "ok" | "error">("idle");
  const [uploadMessage, setUploadMessage] = useState("");

  // Save state
  const [saveMessage, setSaveMessage] = useState("");
  const [savedJobIds, setSavedJobIds] = useState<Set<string>>(new Set());

  // ── Skill coverage ─────────────────────────────────────────────────────────
  const skillCoverage = resumeSkills.length > 0
    ? Math.round((resumeSkills.length / KNOWN_SKILLS.length) * 100)
    : 0;

  // Skills NOT found on resume (for awareness)
  const missingResumeSkills = KNOWN_SKILLS.filter((s) => !resumeSkills.includes(s));

  // ── Resume upload ──────────────────────────────────────────────────────────
  // Endpoint: POST /resumes/upload
  // Accepts: multipart/form-data with field "file" (.pdf or .docx only)
  // Returns: { message, filename, saved_path, text_preview, skills: string[], resume_id }
  const uploadResume = async () => {
    if (!resumeFile) {
      setUploadStatus("error");
      setUploadMessage("Please choose a file first.");
      return;
    }

    const ext = resumeFile.name.split(".").pop()?.toLowerCase();
    if (ext !== "pdf" && ext !== "docx") {
      setUploadStatus("error");
      setUploadMessage("Only PDF and DOCX files are supported by the server.");
      return;
    }

    const formData = new FormData();
    formData.append("file", resumeFile); // field name must be "file"

    try {
      const res = await fetch("http://localhost:8000/resumes/upload", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        // Backend raises HTTPException with detail field
        throw new Error(err?.detail || `Upload failed (${res.status})`);
      }

      const data: {
        message: string;
        filename: string;
        saved_path: string;
        text_preview: string;  // already sliced to 1000 chars server-side
        skills: string[];
        resume_id: number;
      } = await res.json();

      setUploadedFilename(data.filename);
      setSavedPath(data.saved_path);
      setResumePreview(data.text_preview);
      setResumeSkills(data.skills);
      setResumeId(data.resume_id);
      setUploadStatus("ok");
      setUploadMessage(data.message);
      setSaveMessage("");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Resume upload failed.";
      setUploadStatus("error");
      setUploadMessage(msg);
      setUploadedFilename(""); setSavedPath(""); setResumePreview("");
      setResumeSkills([]); setResumeId(null);
    }
  };

  // ── Fetch all jobs ─────────────────────────────────────────────────────────
  // Endpoint: GET /jobs/all/top10?keyword=&location=&job_type=
  const fetchJobs = async () => {
    setLoading(true); setSaveMessage("");
    const params = new URLSearchParams();
    if (keyword.trim()) params.append("keyword", keyword.trim());
    if (location.trim()) params.append("location", location.trim());
    if (jobType.trim()) params.append("job_type", jobType.trim());
    try {
      const url = params.toString()
        ? `http://localhost:8000/jobs/all/top10?${params}`
        : "http://localhost:8000/jobs/all/top10";
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Jobs fetch failed (${res.status})`);
      const data = await res.json();
      setJobs(data.jobs || []); setTotalCount(data.total_count || 0);
    } catch (err) {
      console.error(err); setJobs([]); setTotalCount(0);
    } finally { setLoading(false); }
  };

  // ── Match resume against jobs ──────────────────────────────────────────────
  // Endpoint: GET /jobs/match/{resume_id}?keyword=&location=&job_type=
  const fetchMatchedJobs = async () => {
    if (!resumeId) {
      setUploadStatus("error");
      setUploadMessage("Upload a resume first to enable matching.");
      return;
    }
    setLoading(true); setSaveMessage("");
    const params = new URLSearchParams();
    if (keyword.trim()) params.append("keyword", keyword.trim());
    if (location.trim()) params.append("location", location.trim());
    if (jobType.trim()) params.append("job_type", jobType.trim());
    try {
      const url = params.toString()
        ? `http://localhost:8000/jobs/match/${resumeId}?${params}`
        : `http://localhost:8000/jobs/match/${resumeId}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Match fetch failed (${res.status})`);
      const data = await res.json();
      setJobs(data.jobs || []); setTotalCount(data.total_count || 0);
    } catch (err) {
      console.error(err); setJobs([]); setTotalCount(0);
    } finally { setLoading(false); }
  };

  // ── Save a job ─────────────────────────────────────────────────────────────
  // Endpoint: POST /saved-jobs
  const saveJob = async (job: Job) => {
    if (!resumeId) { setSaveMessage("Upload a resume before saving jobs."); return; }
    const key = `${job.source}-${job.id}`;
    try {
      const res = await fetch("http://localhost:8000/saved-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resume_id: resumeId,
          source: job.source,
          company: job.company || "",
          job_id: String(job.id),
          title: job.title || "",
          location: job.location || "",
          commitment: job.commitment || "",
          absolute_url: job.absolute_url || "",
          match_score: job.match_percentage ?? 0,
          matched_skills: job.matched_skills || [],
        }),
      });
      if (!res.ok) throw new Error(`Save failed (${res.status})`);
      const data = await res.json();
      setSaveMessage(data.message || "Job saved.");
      setSavedJobIds((prev) => new Set(prev).add(key));
    } catch (err) {
      console.error(err); setSaveMessage("Failed to save job.");
    }
  };

  // ── Sort ───────────────────────────────────────────────────────────────────
  const sortedJobs = useMemo(() => {
    const copy = [...jobs];
    if (sortBy === "highest-match") copy.sort((a, b) => (b.match_percentage ?? 0) - (a.match_percentage ?? 0));
    if (sortBy === "lowest-match") copy.sort((a, b) => (a.match_percentage ?? 0) - (b.match_percentage ?? 0));
    if (sortBy === "company-az") copy.sort((a, b) => (a.company || "").localeCompare(b.company || ""));
    if (sortBy === "title-az") copy.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
    return copy;
  }, [jobs, sortBy]);

  // ── Match config ───────────────────────────────────────────────────────────
  const mc = (pct?: number) => {
    if (pct === undefined) return { label: "—", color: "#9a9a92", bg: "#f0ede9", bar: "#aaa8a2" };
    if (pct >= 80) return { label: "Strong", color: "#1d5e2a", bg: "#d4edd8", bar: "#3B6D11" };
    if (pct >= 60) return { label: "Good", color: "#854F0B", bg: "#faeeda", bar: "#EF9F27" };
    return { label: "Partial", color: "#922222", bg: "#fde8e8", bar: "#E24B4A" };
  };

  // ────────────────────────────────────────────────────────────────────────────

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:wght@300;400;500;600&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: 'DM Sans', sans-serif; background: #f7f5f2; color: #1a1a18; }

        .layout { display: flex; min-height: 100vh; }

        /* Sidebar */
        .sidebar { width: 248px; min-width: 248px; background: #1a1a18; display: flex; flex-direction: column; padding: 2rem 1.5rem; position: sticky; top: 0; height: 100vh; overflow-y: auto; }
        .logo    { font-family: 'DM Serif Display', serif; font-size: 1.4rem; letter-spacing: -0.02em; color: #f7f5f2; }
        .tagline { font-size: 0.68rem; letter-spacing: 0.09em; text-transform: uppercase; color: #5a5a52; margin-top: 0.2rem; margin-bottom: 2.5rem; }
        .sb-label { font-size: 0.62rem; letter-spacing: 0.13em; text-transform: uppercase; color: #4a4a42; margin-top: 2rem; margin-bottom: 0.6rem; }
        .sb-row { display: flex; justify-content: space-between; align-items: baseline; padding: 0.42rem 0; border-bottom: 1px solid #252522; }
        .sb-row:last-child { border-bottom: none; }
        .sb-key { font-size: 0.78rem; color: #6a6a62; }
        .sb-val { font-size: 0.88rem; font-weight: 600; color: #f7f5f2; }
        .sb-val.hi  { color: #a8d5b0; }
        .sb-val.dim { color: #4a4a42; }
        .nav-link { display: flex; align-items: center; gap: 0.5rem; font-size: 0.8rem; color: #7a7a72; text-decoration: none; padding: 0.45rem 0; border-bottom: 1px solid #252522; transition: color 0.15s; }
        .nav-link:hover, .nav-link.on { color: #f7f5f2; }

        /* Main */
        .main { flex: 1; min-width: 0; display: flex; flex-direction: column; }

        /* Topbar */
        .topbar { background: #f7f5f2; border-bottom: 1px solid #e2ddd8; padding: 1rem 2.5rem; display: flex; align-items: center; justify-content: space-between; position: sticky; top: 0; z-index: 10; }
        .topbar-title { font-size: 0.75rem; letter-spacing: 0.07em; text-transform: uppercase; color: #8a8a82; }
        .topbar-right { display: flex; align-items: center; gap: 0.75rem; }
        .resume-chip { display: flex; align-items: center; gap: 0.4rem; font-size: 0.74rem; background: #f0ede9; color: #6a6a62; border-radius: 100px; padding: 0.25rem 0.7rem; }
        .resume-chip.active { background: #d4edd8; color: #1d5e2a; }

        /* Content */
        .content { padding: 2rem 2.5rem; }
        .eyebrow { font-size: 0.62rem; letter-spacing: 0.14em; text-transform: uppercase; color: #9a9a92; margin-bottom: 0.3rem; }
        .section-title { font-family: 'DM Serif Display', serif; font-size: 1.5rem; letter-spacing: -0.02em; margin-bottom: 1.25rem; }

        /* Card */
        .card { background: #fff; border: 1px solid #e2ddd8; border-radius: 13px; padding: 1.6rem; margin-bottom: 1.5rem; }

        /* Form */
        .field-label { display: block; font-size: 0.68rem; letter-spacing: 0.09em; text-transform: uppercase; color: #8a8a82; font-weight: 500; margin-bottom: 0.38rem; }
        input[type="text"], select { width: 100%; background: #faf9f7; border: 1px solid #ddd9d3; border-radius: 8px; padding: 0.6rem 0.85rem; font-size: 0.85rem; font-family: 'DM Sans', sans-serif; color: #1a1a18; outline: none; transition: border-color 0.15s, background 0.15s; appearance: none; }
        input[type="text"]:focus, select:focus { border-color: #1a1a18; background: #fff; }
        select { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' stroke='%238a8a82' stroke-width='1.5' fill='none' stroke-linecap='round'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 0.7rem center; padding-right: 2rem; }

        /* Upload zone */
        .upload-zone { background: #faf9f7; border: 1.5px dashed #ccc8c2; border-radius: 10px; padding: 1.1rem 1.4rem; display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; transition: border-color 0.15s; margin-bottom: 0.6rem; }
        .upload-zone:hover { border-color: #aaa8a2; }
        input[type="file"] { flex: 1; min-width: 0; font-size: 0.82rem; font-family: 'DM Sans', sans-serif; color: #5a5a52; }

        /* Buttons */
        .btn-p { display: inline-flex; align-items: center; gap: 0.35rem; background: #1a1a18; color: #f7f5f2; border: none; border-radius: 8px; padding: 0.58rem 1.1rem; font-size: 0.8rem; font-weight: 600; font-family: 'DM Sans', sans-serif; cursor: pointer; transition: background 0.15s; text-decoration: none; white-space: nowrap; }
        .btn-p:hover { background: #333330; }
        .btn-g { display: inline-flex; align-items: center; gap: 0.35rem; background: transparent; color: #4a4a42; border: 1px solid #ddd9d3; border-radius: 8px; padding: 0.58rem 1.1rem; font-size: 0.8rem; font-weight: 500; font-family: 'DM Sans', sans-serif; cursor: pointer; transition: all 0.15s; text-decoration: none; white-space: nowrap; }
        .btn-g:hover { background: #ede9e4; color: #1a1a18; border-color: #c8c4be; }
        .btn-g:disabled { opacity: 0.45; cursor: not-allowed; }
        .btn-accent { display: inline-flex; align-items: center; gap: 0.35rem; background: #2d5a3d; color: #fff; border: none; border-radius: 8px; padding: 0.58rem 1.1rem; font-size: 0.8rem; font-weight: 600; font-family: 'DM Sans', sans-serif; cursor: pointer; transition: background 0.15s; }
        .btn-accent:hover { background: #1f4029; }

        /* Messages */
        .msg { border-radius: 8px; padding: 0.65rem 1rem; font-size: 0.8rem; margin-bottom: 1rem; }
        .msg-ok  { background: #d4edd8; color: #1d5e2a; border: 1px solid #a8d5b0; }
        .msg-err { background: #fde8e8; color: #922222; border: 1px solid #f5c1c1; }
        .msg-neu { background: #f0ede9; color: #4a4a42; border: 1px solid #ddd9d3; }

        /* Info grid */
        .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; margin-bottom: 1rem; }
        .info-cell { background: #faf9f7; border: 1px solid #e2ddd8; border-radius: 8px; padding: 0.8rem 1rem; }
        .info-cell-label { font-size: 0.62rem; letter-spacing: 0.1em; text-transform: uppercase; color: #9a9a92; margin-bottom: 0.3rem; }
        .info-cell-value { font-size: 0.84rem; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

        /* Coverage bar */
        .cov-bar  { height: 4px; border-radius: 100px; background: #e2ddd8; overflow: hidden; margin-top: 0.5rem; }
        .cov-fill { height: 100%; border-radius: 100px; background: #2d5a3d; transition: width 0.5s; }

        /* Skill pills */
        .skill         { display: inline-block; background: #f0ede9; color: #4a4a42; border-radius: 100px; padding: 0.22rem 0.65rem; font-size: 0.75rem; font-weight: 500; }
        .skill-match   { background: #d4edd8; color: #1d5e2a; }
        .skill-missing { background: #fde8e8; color: #922222; }
        .skill-dim     { background: #f0ede9; color: #9a9a92; }

        /* Tag */
        .tag { display: inline-block; font-size: 0.62rem; letter-spacing: 0.08em; text-transform: uppercase; font-weight: 600; padding: 0.16rem 0.5rem; border-radius: 4px; background: #f0ede9; color: #6a6a62; }

        /* Job cards */
        .jcard { background: #fff; border: 1px solid #e2ddd8; border-radius: 13px; margin-bottom: 0.85rem; overflow: hidden; transition: box-shadow 0.18s, border-color 0.18s; }
        .jcard:hover { box-shadow: 0 4px 18px rgba(0,0,0,0.065); border-color: #ccc8c2; }
        .jcard-header { padding: 1.3rem 1.6rem 1rem; }
        .jtitle { font-family: 'DM Serif Display', serif; font-size: 1.2rem; letter-spacing: -0.02em; margin: 0.4rem 0 0.3rem; }
        .jmeta  { font-size: 0.8rem; color: #7a7a72; display: flex; gap: 1rem; flex-wrap: wrap; }
        .match-block { border-top: 1px solid #f0ede9; padding: 1rem 1.6rem; display: flex; align-items: center; gap: 1.5rem; flex-wrap: wrap; }
        .match-pct { font-family: 'DM Serif Display', serif; font-size: 2.2rem; line-height: 1; letter-spacing: -0.03em; }
        .match-bar-track { flex: 1; min-width: 100px; height: 4px; background: #ede9e4; border-radius: 100px; overflow: hidden; }
        .match-bar-fill  { height: 100%; border-radius: 100px; transition: width 0.4s; }
        .match-reason { flex: 2; min-width: 140px; font-size: 0.8rem; color: #6a6a62; line-height: 1.55; }
        .skills-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; padding: 1rem 1.6rem 1.25rem; border-top: 1px solid #f0ede9; }
        .action-row { padding: 0.9rem 1.6rem; border-top: 1px solid #f0ede9; display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; }

        /* Misc */
        .loading-dots span { animation: blink 1.2s infinite; }
        .loading-dots span:nth-child(2) { animation-delay: 0.2s; }
        .loading-dots span:nth-child(3) { animation-delay: 0.4s; }
        @keyframes blink { 0%,80%,100%{opacity:0} 40%{opacity:1} }

        details summary { cursor: pointer; font-size: 0.74rem; color: #6a6a62; font-weight: 500; letter-spacing: 0.04em; text-transform: uppercase; list-style: none; user-select: none; }
        details summary::-webkit-details-marker { display: none; }
        details[open] summary { color: #1a1a18; }
        pre { font-size: 0.74rem; line-height: 1.65; color: #5a5a52; white-space: pre-wrap; background: #faf9f7; border-radius: 8px; padding: 1rem; margin-top: 0.75rem; max-height: 240px; overflow-y: auto; border: 1px solid #e2ddd8; }

        @media (max-width: 860px)  { .sidebar { display: none; } .content { padding: 1.5rem; } .info-grid { grid-template-columns: 1fr; } .skills-grid { grid-template-columns: 1fr; } }
        @media (max-width: 700px)  { .search-grid { grid-template-columns: 1fr 1fr !important; } }
        @media (max-width: 600px)  { .topbar { padding: 0.9rem 1.25rem; } .search-grid { grid-template-columns: 1fr !important; } .match-block { flex-direction: column; align-items: flex-start; gap: 0.75rem; } }
      `}</style>

      <div className="layout">

        {/* ── Sidebar ───────────────────────────────────────────────────────── */}
        <aside className="sidebar">
          <div className="logo">Talentpath</div>
          <div className="tagline">Intelligent job matching</div>

          <div className="sb-label">Resume</div>
          <div className="sb-row">
            <span className="sb-key">Status</span>
            <span className={`sb-val ${resumeId ? "hi" : "dim"}`}>{resumeId ? "Active" : "None"}</span>
          </div>
          <div className="sb-row">
            <span className="sb-key">ID</span>
            <span className="sb-val">{resumeId ?? "—"}</span>
          </div>
          <div className="sb-row">
            <span className="sb-key">Skills found</span>
            <span className="sb-val">{resumeSkills.length > 0 ? `${resumeSkills.length} / ${KNOWN_SKILLS.length}` : "—"}</span>
          </div>
          <div className="sb-row">
            <span className="sb-key">Coverage</span>
            <span className="sb-val">{resumeSkills.length > 0 ? `${skillCoverage}%` : "—"}</span>
          </div>

          <div className="sb-label">Search</div>
          <div className="sb-row">
            <span className="sb-key">Jobs shown</span>
            <span className="sb-val">{totalCount}</span>
          </div>
          <div className="sb-row">
            <span className="sb-key">Jobs saved</span>
            <span className="sb-val">{savedJobIds.size}</span>
          </div>

          <div className="sb-label" style={{ marginTop: "auto", paddingTop: "2rem" }}>Navigate</div>
          <a href="/" className="nav-link on">⊞ Dashboard</a>
          <a href="/saved-jobs" className="nav-link">→ Saved jobs</a>
        </aside>

        {/* ── Main ──────────────────────────────────────────────────────────── */}
        <div className="main">

          {/* Topbar */}
          <div className="topbar">
            <span className="topbar-title">Job Dashboard</span>
            <div className="topbar-right">
              <div className={`resume-chip ${resumeId ? "active" : ""}`}>
                <span style={{ width: 7, height: 7, borderRadius: "50%", background: resumeId ? "#3B6D11" : "#aaa8a2", display: "inline-block" }} />
                {resumeId ? `Resume #${resumeId} · ${resumeSkills.length} skills` : "No resume uploaded"}
              </div>
              <a href="/saved-jobs" className="btn-g" style={{ fontSize: "0.76rem", padding: "0.4rem 0.85rem" }}>
                Saved jobs →
              </a>
            </div>
          </div>

          <div className="content">

            {/* ── Step 1: Resume ─────────────────────────────────────────────── */}
            <div className="eyebrow">Step 1</div>
            <div className="section-title">Upload your resume</div>

            <div className="card">
              <div className="upload-zone">
                <input
                  type="file"
                  accept=".pdf,.docx"
                  onChange={(e) => {
                    setResumeFile(e.target.files?.[0] || null);
                    setUploadStatus("idle");
                    setUploadMessage("");
                  }}
                />
                <button className="btn-p" onClick={uploadResume}>Upload</button>
              </div>

              <p style={{ fontSize: "0.71rem", color: "#9a9a92", marginBottom: "1rem" }}>
                Accepted: PDF, DOCX · Skills are matched against {KNOWN_SKILLS.length} common technical competencies
              </p>

              {/* Feedback banner */}
              {uploadMessage && (
                <div className={`msg ${uploadStatus === "ok" ? "msg-ok" : uploadStatus === "error" ? "msg-err" : "msg-neu"}`}>
                  {uploadMessage}
                </div>
              )}

              {/* Post-upload details */}
              {uploadedFilename && (
                <>
                  <div className="info-grid">
                    <div className="info-cell">
                      <div className="info-cell-label">Filename</div>
                      <div className="info-cell-value" title={uploadedFilename}>{uploadedFilename}</div>
                    </div>
                    <div className="info-cell">
                      <div className="info-cell-label">Resume ID</div>
                      <div className="info-cell-value">#{resumeId}</div>
                    </div>
                    <div className="info-cell" style={{ gridColumn: "span 2" }}>
                      <div className="info-cell-label">Server path</div>
                      <div className="info-cell-value" style={{ fontSize: "0.76rem", color: "#7a7a72", fontFamily: "monospace" }} title={savedPath}>{savedPath}</div>
                    </div>
                  </div>

                  {/* Skill coverage bar */}
                  {resumeSkills.length > 0 && (
                    <div style={{ marginBottom: "1rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                        <span className="field-label">Skill coverage ({resumeSkills.length} of {KNOWN_SKILLS.length} detected)</span>
                        <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#2d5a3d" }}>{skillCoverage}%</span>
                      </div>
                      <div className="cov-bar"><div className="cov-fill" style={{ width: `${skillCoverage}%` }} /></div>
                    </div>
                  )}

                  {/* Detected skills */}
                  {resumeSkills.length > 0 && (
                    <div style={{ marginBottom: "0.85rem" }}>
                      <div className="field-label" style={{ marginBottom: "0.5rem" }}>Detected on your resume</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                        {resumeSkills.map((s) => <span key={s} className="skill skill-match">{s}</span>)}
                      </div>
                    </div>
                  )}

                  {/* Skills not on resume — useful awareness */}
                  {resumeSkills.length > 0 && missingResumeSkills.length > 0 && (
                    <details style={{ marginBottom: "0.85rem" }}>
                      <summary>▸ Not detected ({missingResumeSkills.length} skills)</summary>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginTop: "0.6rem" }}>
                        {missingResumeSkills.map((s) => <span key={s} className="skill skill-dim">{s}</span>)}
                      </div>
                    </details>
                  )}

                  {/* Text preview — 1000 chars, truncated by server */}
                  {resumePreview && (
                    <details>
                      <summary>▸ Resume text preview (first 1,000 chars)</summary>
                      <pre>{resumePreview}</pre>
                    </details>
                  )}
                </>
              )}
            </div>

            {/* ── Step 2: Search ──────────────────────────────────────────────── */}
            <div className="eyebrow">Step 2</div>
            <div className="section-title">Search & match</div>

            <div className="card">
              <div className="search-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "0.85rem", marginBottom: "1rem" }}>
                <div>
                  <label className="field-label">Keyword</label>
                  <input type="text" placeholder="e.g. Data Engineer" value={keyword} onChange={(e) => setKeyword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && fetchJobs()} />
                </div>
                <div>
                  <label className="field-label">Location</label>
                  <input type="text" placeholder="e.g. New York, NY" value={location} onChange={(e) => setLocation(e.target.value)} onKeyDown={(e) => e.key === "Enter" && fetchJobs()} />
                </div>
                <div>
                  <label className="field-label">Job type</label>
                  <select value={jobType} onChange={(e) => setJobType(e.target.value)}>
                    <option value="">All types</option>
                    <option value="Full-time">Full-time</option>
                    <option value="Contract">Contract</option>
                    <option value="Internship">Internship</option>
                    <option value="Part-time">Part-time</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">Sort by</label>
                  <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                    <option value="highest-match">Highest match</option>
                    <option value="lowest-match">Lowest match</option>
                    <option value="company-az">Company A–Z</option>
                    <option value="title-az">Title A–Z</option>
                  </select>
                </div>
              </div>

              <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
                <button className="btn-g" onClick={fetchJobs}>Browse all jobs</button>
                <button className="btn-accent" onClick={fetchMatchedJobs} title={!resumeId ? "Upload a resume first" : ""}>
                  ✦ Match my resume
                </button>
                {!resumeId && (
                  <span style={{ fontSize: "0.74rem", color: "#9a9a92" }}>↑ Upload a resume to enable matching</span>
                )}
              </div>
            </div>

            {/* ── Step 3: Results ─────────────────────────────────────────────── */}
            <div className="eyebrow">Step 3</div>
            <div className="section-title" style={{ marginBottom: "0.75rem" }}>
              {totalCount > 0 ? `${totalCount} positions found` : "Results"}
            </div>

            {saveMessage && <div className="msg msg-neu">{saveMessage}</div>}

            {loading ? (
              <div className="card" style={{ textAlign: "center", padding: "3rem" }}>
                <span style={{ fontSize: "0.85rem", color: "#8a8a82" }}>
                  Searching<span className="loading-dots"><span>.</span><span>.</span><span>.</span></span>
                </span>
              </div>
            ) : sortedJobs.length === 0 ? (
              <div className="card" style={{ textAlign: "center", padding: "3.5rem 2rem" }}>
                <div style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.2rem", marginBottom: "0.5rem" }}>No results yet</div>
                <div style={{ fontSize: "0.83rem", color: "#8a8a82" }}>Browse all jobs or upload a resume and run matching.</div>
              </div>
            ) : (
              <div>
                {sortedJobs.map((job) => {
                  const key = `${job.source}-${job.id}`;
                  const cfg = mc(job.match_percentage);
                  const saved = savedJobIds.has(key);
                  const hasMatch = typeof job.match_percentage === "number";

                  return (
                    <article key={key} className="jcard">
                      {/* Header */}
                      <div className="jcard-header">
                        <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "0.4rem" }}>
                          <span className="tag">{job.source || "Source"}</span>
                          {job.commitment && <span className="tag">{job.commitment}</span>}
                          {saved && <span className="tag" style={{ background: "#d4edd8", color: "#1d5e2a" }}>Saved</span>}
                        </div>
                        <div className="jtitle">{job.title || "Untitled position"}</div>
                        <div className="jmeta">
                          {job.company && <span>🏢 {job.company}</span>}
                          {job.location && <span>📍 {job.location}</span>}
                        </div>
                      </div>

                      {/* Match block */}
                      {hasMatch && (
                        <div className="match-block">
                          <div>
                            <div style={{ fontSize: "0.62rem", letterSpacing: "0.1em", textTransform: "uppercase", color: "#9a9a92", marginBottom: "0.2rem" }}>Resume match</div>
                            <span className="match-pct" style={{ color: cfg.color }}>{job.match_percentage}%</span>
                          </div>
                          <div style={{ flex: 1, minWidth: 100 }}>
                            <div style={{ fontSize: "0.67rem", fontWeight: 700, letterSpacing: "0.07em", textTransform: "uppercase", color: cfg.color, marginBottom: "0.4rem" }}>{cfg.label}</div>
                            <div className="match-bar-track">
                              <div className="match-bar-fill" style={{ width: `${job.match_percentage}%`, background: cfg.bar }} />
                            </div>
                          </div>
                          {job.reason && <div className="match-reason">{job.reason}</div>}
                        </div>
                      )}

                      {/* Skills breakdown */}
                      {hasMatch && (job.matched_skills?.length || job.missing_skills?.length) ? (
                        <div className="skills-grid">
                          <div>
                            <div className="field-label" style={{ marginBottom: "0.5rem" }}>Matched ({job.matched_skills?.length ?? 0})</div>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                              {job.matched_skills?.length
                                ? job.matched_skills.map((s) => <span key={s} className="skill skill-match">{s}</span>)
                                : <span style={{ fontSize: "0.78rem", color: "#9a9a92" }}>None</span>}
                            </div>
                          </div>
                          <div>
                            <div className="field-label" style={{ marginBottom: "0.5rem" }}>Gaps ({job.missing_skills?.length ?? 0})</div>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                              {job.missing_skills?.length
                                ? job.missing_skills.map((s) => <span key={s} className="skill skill-missing">{s}</span>)
                                : <span style={{ fontSize: "0.78rem", color: "#9a9a92" }}>None</span>}
                            </div>
                          </div>
                        </div>
                      ) : null}

                      {/* Actions */}
                      <div className="action-row">
                        {job.absolute_url ? (
                          <a href={job.absolute_url} target="_blank" rel="noopener noreferrer" className="btn-p">View position →</a>
                        ) : (
                          <span style={{ fontSize: "0.78rem", color: "#9a9a92" }}>No apply link</span>
                        )}
                        <button onClick={() => saveJob(job)} disabled={saved} className="btn-g" style={saved ? { opacity: 0.5, cursor: "default" } : {}}>
                          {saved ? "✓ Saved" : "Save job"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

          </div>
        </div>
      </div>
    </>
  );
}