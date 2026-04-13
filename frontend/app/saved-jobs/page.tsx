"use client";

import { useEffect, useMemo, useState } from "react";

type SavedJob = {
    id: number;
    title?: string;
    company?: string;
    location?: string;
    commitment?: string;
    absolute_url?: string;
    match_score?: number;
    matched_skills?: string;
    status?: string;
    notes?: string;
};

const STAGES = ["Saved", "Applied", "Interview", "Offer", "Rejected"] as const;
type Stage = typeof STAGES[number];

const STAGE_CONFIG: Record<Stage, { color: string; bg: string; dot: string }> = {
    Saved: { color: "#6a6a62", bg: "#f0ede9", dot: "#aaa8a2" },
    Applied: { color: "#185FA5", bg: "#e6f1fb", dot: "#378ADD" },
    Interview: { color: "#854F0B", bg: "#faeeda", dot: "#EF9F27" },
    Offer: { color: "#1d5e2a", bg: "#d4edd8", dot: "#3B6D11" },
    Rejected: { color: "#922222", bg: "#fde8e8", dot: "#E24B4A" },
};

export default function SavedJobsPage() {
    const [jobs, setJobs] = useState<SavedJob[]>([]);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState<"All" | Stage>("All");
    const [view, setView] = useState<"list" | "board">("list");
    const [updatingId, setUpdatingId] = useState<number | null>(null);
    const [deletingId, setDeletingId] = useState<number | null>(null);
    const [expandedId, setExpandedId] = useState<number | null>(null);

    const fetchSavedJobs = async () => {
        try {
            const res = await fetch("http://localhost:8000/saved-jobs");
            const data = await res.json();
            if (Array.isArray(data)) setJobs(data);
            else if (Array.isArray(data.jobs)) setJobs(data.jobs);
            else setJobs([]);
        } catch (err) {
            console.error(err);
            setJobs([]);
        } finally {
            setLoading(false);
        }
    };

    const deleteJob = async (id: number) => {
        setDeletingId(id);
        try {
            const res = await fetch(`http://localhost:8000/saved-jobs/${id}`, { method: "DELETE" });
            if (!res.ok) throw new Error("Delete failed");
            setJobs((prev) => prev.filter((j) => j.id !== id));
        } catch (err) {
            console.error(err);
        } finally {
            setDeletingId(null);
        }
    };

    const updateStatus = async (id: number, status: string) => {
        setUpdatingId(id);
        try {
            const res = await fetch(`http://localhost:8000/saved-jobs/${id}/status`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status }),
            });
            if (!res.ok) throw new Error("Status update failed");
            setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, status } : j)));
        } catch (err) {
            console.error(err);
        } finally {
            setUpdatingId(null);
        }
    };

    useEffect(() => { fetchSavedJobs(); }, []);

    const getStage = (job: SavedJob): Stage =>
        STAGES.includes(job.status as Stage) ? (job.status as Stage) : "Saved";

    const skillsList = (job: SavedJob): string[] => {
        if (!job.matched_skills) return [];
        try { return JSON.parse(job.matched_skills); }
        catch { return job.matched_skills.split(",").map((s) => s.trim()).filter(Boolean); }
    };

    const getMatchColor = (score?: number) => {
        if (!score) return "#9a9a92";
        if (score >= 80) return "#1d5e2a";
        if (score >= 60) return "#854F0B";
        return "#922222";
    };

    const counts = useMemo(() => {
        const c: Record<string, number> = { All: jobs.length };
        STAGES.forEach((s) => { c[s] = jobs.filter((j) => getStage(j) === s).length; });
        return c;
    }, [jobs]);

    const filteredJobs = useMemo(() =>
        statusFilter === "All" ? jobs : jobs.filter((j) => getStage(j) === statusFilter),
        [jobs, statusFilter]
    );

    const avgMatch = jobs.length > 0
        ? Math.round(jobs.reduce((a, j) => a + (j.match_score || 0), 0) / jobs.length)
        : null;

    return (
        <>
            <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:wght@300;400;500;600&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: 'DM Sans', sans-serif; background: #f7f5f2; color: #1a1a18; }

        .layout { display: flex; min-height: 100vh; }

        /* ── Sidebar ── */
        .sidebar {
          width: 240px; min-width: 240px; background: #1a1a18; color: #f7f5f2;
          display: flex; flex-direction: column; padding: 2rem 1.5rem;
          position: sticky; top: 0; height: 100vh; overflow-y: auto;
        }
        .logo { font-family: 'DM Serif Display', serif; font-size: 1.4rem; letter-spacing: -0.02em; }
        .tagline { font-size: 0.68rem; letter-spacing: 0.09em; text-transform: uppercase; color: #6a6a62; margin-top: 0.2rem; margin-bottom: 2.5rem; }
        .sb-label { font-size: 0.62rem; letter-spacing: 0.13em; text-transform: uppercase; color: #4a4a42; margin-top: 2rem; margin-bottom: 0.6rem; }
        .sb-row { display: flex; justify-content: space-between; align-items: center; padding: 0.4rem 0; border-bottom: 1px solid #252522; }
        .sb-row:last-child { border-bottom: none; }
        .sb-key { font-size: 0.78rem; color: #7a7a72; }
        .sb-val { font-size: 0.9rem; font-weight: 600; }
        .sb-val.hi { color: #a8d5b0; }
        .nav-link { display: flex; align-items: center; gap: 0.5rem; font-size: 0.8rem; color: #7a7a72; text-decoration: none; padding: 0.45rem 0; border-bottom: 1px solid #252522; transition: color 0.15s; }
        .nav-link:hover, .nav-link.on { color: #f7f5f2; }
        .stage-row { display: flex; align-items: center; justify-content: space-between; padding: 0.35rem 0; }
        .stage-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
        .stage-lbl { font-size: 0.78rem; color: #9a9a92; margin-left: 0.5rem; }
        .stage-cnt { font-size: 0.8rem; font-weight: 600; }

        /* ── Main ── */
        .main { flex: 1; min-width: 0; display: flex; flex-direction: column; }

        /* ── Topbar ── */
        .topbar {
          background: #f7f5f2; border-bottom: 1px solid #e2ddd8;
          padding: 1rem 2.5rem; display: flex; align-items: center;
          justify-content: space-between; position: sticky; top: 0; z-index: 10;
        }
        .topbar-left { display: flex; align-items: center; gap: 0.85rem; }
        .topbar-title { font-size: 0.75rem; letter-spacing: 0.07em; text-transform: uppercase; color: #8a8a82; }
        .view-toggle { display: flex; background: #ede9e4; border-radius: 7px; padding: 3px; gap: 2px; }
        .vbtn { background: transparent; border: none; border-radius: 5px; padding: 0.28rem 0.7rem; font-size: 0.74rem; font-weight: 500; font-family: 'DM Sans', sans-serif; cursor: pointer; color: #7a7a72; transition: all 0.15s; }
        .vbtn.on { background: #fff; color: #1a1a18; box-shadow: 0 1px 3px rgba(0,0,0,0.09); }

        /* ── Content ── */
        .content { padding: 2rem 2.5rem; flex: 1; }
        .eyebrow { font-size: 0.63rem; letter-spacing: 0.14em; text-transform: uppercase; color: #9a9a92; margin-bottom: 0.3rem; }
        .page-title { font-family: 'DM Serif Display', serif; font-size: 2rem; letter-spacing: -0.025em; margin-bottom: 0.3rem; }
        .page-sub { font-size: 0.83rem; color: #7a7a72; margin-bottom: 1.75rem; }

        /* ── Pipeline bar ── */
        .pipe-bar { display: flex; height: 5px; border-radius: 100px; overflow: hidden; gap: 2px; margin-bottom: 1.75rem; }
        .pipe-seg { transition: flex 0.4s; min-width: 0; }

        /* ── Filter tabs ── */
        .filter-row { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 1.5rem; }
        .ftab { display: flex; align-items: center; gap: 0.5rem; background: #fff; border: 1px solid #e2ddd8; border-radius: 9px; padding: 0.55rem 0.9rem; cursor: pointer; transition: all 0.15s; font-family: 'DM Sans', sans-serif; }
        .ftab:hover { border-color: #ccc8c2; background: #faf9f7; }
        .ftab.on { background: #1a1a18; border-color: #1a1a18; }
        .ftab-label { font-size: 0.78rem; font-weight: 500; color: #5a5a52; transition: color 0.15s; }
        .ftab.on .ftab-label { color: #f7f5f2; }
        .ftab-count { font-size: 0.72rem; font-weight: 700; background: #f0ede9; color: #6a6a62; border-radius: 100px; padding: 0.1rem 0.5rem; transition: all 0.15s; }
        .ftab.on .ftab-count { background: #333330; color: #f7f5f2; }

        /* ── Buttons ── */
        .btn-p { display: inline-flex; align-items: center; gap: 0.35rem; background: #1a1a18; color: #f7f5f2; border: none; border-radius: 7px; padding: 0.5rem 1rem; font-size: 0.78rem; font-weight: 600; font-family: 'DM Sans', sans-serif; cursor: pointer; transition: background 0.15s; text-decoration: none; white-space: nowrap; }
        .btn-p:hover { background: #333330; }
        .btn-g { display: inline-flex; align-items: center; gap: 0.35rem; background: transparent; color: #5a5a52; border: 1px solid #ddd9d3; border-radius: 7px; padding: 0.5rem 1rem; font-size: 0.78rem; font-weight: 500; font-family: 'DM Sans', sans-serif; cursor: pointer; transition: all 0.15s; text-decoration: none; white-space: nowrap; }
        .btn-g:hover { background: #ede9e4; color: #1a1a18; border-color: #c8c4be; }
        .btn-x { background: transparent; border: none; cursor: pointer; color: #c8c4be; font-size: 0.82rem; padding: 0.3rem 0.4rem; border-radius: 5px; transition: color 0.15s, background 0.15s; font-family: 'DM Sans', sans-serif; }
        .btn-x:hover { color: #922; background: #fde8e8; }
        .btn-x:disabled { opacity: 0.4; cursor: not-allowed; }

        /* ── Stage select ── */
        .stsel { appearance: none; background: #faf9f7 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='9' height='5' viewBox='0 0 9 5'%3E%3Cpath d='M1 1l3.5 3L8 1' stroke='%238a8a82' stroke-width='1.4' fill='none' stroke-linecap='round'/%3E%3C/svg%3E") no-repeat right 0.55rem center; border: 1px solid #ddd9d3; border-radius: 7px; padding: 0.42rem 1.8rem 0.42rem 0.7rem; font-size: 0.78rem; font-family: 'DM Sans', sans-serif; color: #1a1a18; cursor: pointer; outline: none; transition: border-color 0.15s; }
        .stsel:focus { border-color: #1a1a18; }
        .stsel:disabled { opacity: 0.5; }

        /* ── Status badge ── */
        .badge { display: inline-flex; align-items: center; gap: 0.32rem; border-radius: 100px; padding: 0.18rem 0.6rem; font-size: 0.7rem; font-weight: 600; letter-spacing: 0.04em; flex-shrink: 0; }

        /* ── Tag ── */
        .tag { display: inline-block; font-size: 0.62rem; letter-spacing: 0.08em; text-transform: uppercase; font-weight: 600; padding: 0.16rem 0.5rem; border-radius: 4px; background: #f0ede9; color: #6a6a62; }

        /* ── Skill pill ── */
        .skill { display: inline-block; background: #d4edd8; color: #1d5e2a; border-radius: 100px; padding: 0.2rem 0.6rem; font-size: 0.73rem; font-weight: 500; }

        /* ── Match ring ── */
        .ring-wrap { position: relative; width: 50px; height: 50px; flex-shrink: 0; }
        .ring-wrap svg { transform: rotate(-90deg); display: block; }
        .ring-label { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 0.68rem; font-weight: 700; }

        /* ── List card ── */
        .jcard { background: #fff; border: 1px solid #e2ddd8; border-radius: 13px; margin-bottom: 0.75rem; overflow: hidden; transition: box-shadow 0.18s, border-color 0.18s; }
        .jcard:hover { box-shadow: 0 4px 18px rgba(0,0,0,0.065); border-color: #ccc8c2; }
        .jcard-top { padding: 1.2rem 1.5rem; display: flex; align-items: center; gap: 1.1rem; }
        .jcard-info { flex: 1; min-width: 0; }
        .jtitle { font-family: 'DM Serif Display', serif; font-size: 1.1rem; letter-spacing: -0.02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin: 0.3rem 0 0.25rem; }
        .jmeta { font-size: 0.78rem; color: #7a7a72; display: flex; gap: 1rem; flex-wrap: wrap; }
        .jcard-ctrl { display: flex; align-items: center; gap: 0.45rem; flex-shrink: 0; }
        .jcard-exp { border-top: 1px solid #f0ede9; padding: 1rem 1.5rem; background: #faf9f7; display: flex; gap: 1.5rem; flex-wrap: wrap; }

        /* ── Board ── */
        .board { display: grid; grid-template-columns: repeat(5, 1fr); gap: 0.75rem; align-items: start; }
        .bcol { background: #f0ede9; border-radius: 11px; padding: 0.8rem; }
        .bcol-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.7rem; }
        .bcol-title { font-size: 0.68rem; font-weight: 700; letter-spacing: 0.09em; text-transform: uppercase; }
        .bcol-cnt { font-size: 0.7rem; font-weight: 700; background: #fff; border-radius: 100px; padding: 0.08rem 0.48rem; color: #6a6a62; }
        .bcard { background: #fff; border: 1px solid #e2ddd8; border-radius: 9px; padding: 0.85rem 0.95rem; margin-bottom: 0.55rem; transition: box-shadow 0.15s; }
        .bcard:last-child { margin-bottom: 0; }
        .bcard:hover { box-shadow: 0 3px 10px rgba(0,0,0,0.07); }
        .bcard-title { font-family: 'DM Serif Display', serif; font-size: 0.92rem; letter-spacing: -0.015em; line-height: 1.3; margin-bottom: 0.2rem; }
        .bcard-co { font-size: 0.72rem; color: #7a7a72; margin-bottom: 0.55rem; }
        .bcard-foot { display: flex; align-items: center; justify-content: space-between; gap: 0.35rem; }
        .bcard-score { font-size: 0.7rem; font-weight: 700; }
        .bcard-sel { appearance: none; font-size: 0.7rem; font-family: 'DM Sans', sans-serif; background: transparent; border: none; cursor: pointer; outline: none; color: #6a6a62; padding: 0; }
        .bcard-link { display: inline-block; margin-top: 0.5rem; font-size: 0.7rem; color: #185FA5; text-decoration: none; font-weight: 500; }
        .bcard-link:hover { text-decoration: underline; }

        /* ── Empty ── */
        .empty { text-align: center; padding: 4rem 2rem; }
        .empty-icon { font-size: 2.5rem; opacity: 0.18; display: block; margin-bottom: 1rem; }

        /* ── Responsive ── */
        @media (max-width: 1120px) { .board { grid-template-columns: repeat(3, 1fr); } }
        @media (max-width: 860px) { .sidebar { display: none; } .content { padding: 1.5rem; } .board { grid-template-columns: 1fr 1fr; } }
        @media (max-width: 520px) { .board { grid-template-columns: 1fr; } .topbar { padding: 0.85rem 1.25rem; } .jcard-top { flex-wrap: wrap; } }
      `}</style>

            <div className="layout">
                {/* ── Sidebar ── */}
                <aside className="sidebar">
                    <div className="logo">Talentpath</div>
                    <div className="tagline">Intelligent job matching</div>

                    <div className="sb-label">Navigate</div>
                    <a href="/" className="nav-link">← Dashboard</a>
                    <a href="/saved-jobs" className="nav-link on">⊞ Saved jobs</a>

                    <div className="sb-label">Pipeline</div>
                    {STAGES.map((s) => (
                        <div key={s} className="stage-row">
                            <span style={{ display: "flex", alignItems: "center" }}>
                                <span className="stage-dot" style={{ background: STAGE_CONFIG[s].dot }} />
                                <span className="stage-lbl">{s}</span>
                            </span>
                            <span className="stage-cnt">{counts[s] ?? 0}</span>
                        </div>
                    ))}

                    <div className="sb-label" style={{ marginTop: "auto", paddingTop: "2rem" }}>Summary</div>
                    <div className="sb-row">
                        <span className="sb-key">Total saved</span>
                        <span className="sb-val">{jobs.length}</span>
                    </div>
                    <div className="sb-row">
                        <span className="sb-key">Avg match</span>
                        <span className={`sb-val ${avgMatch && avgMatch >= 70 ? "hi" : ""}`}>
                            {avgMatch !== null ? `${avgMatch}%` : "—"}
                        </span>
                    </div>
                    <div className="sb-row" style={{ borderBottom: "none" }}>
                        <span className="sb-key">Interviews</span>
                        <span className="sb-val">{counts["Interview"] ?? 0}</span>
                    </div>
                </aside>

                {/* ── Main ── */}
                <div className="main">
                    {/* Topbar */}
                    <div className="topbar">
                        <div className="topbar-left">
                            <span className="topbar-title">Saved jobs</span>
                            <div className="view-toggle">
                                <button className={`vbtn ${view === "list" ? "on" : ""}`} onClick={() => setView("list")}>List</button>
                                <button className={`vbtn ${view === "board" ? "on" : ""}`} onClick={() => setView("board")}>Board</button>
                            </div>
                        </div>
                        <a href="/" className="btn-g" style={{ fontSize: "0.75rem", padding: "0.38rem 0.8rem" }}>
                            + Find more jobs
                        </a>
                    </div>

                    <div className="content">
                        <div className="eyebrow">Application tracker</div>
                        <div className="page-title">Saved positions</div>
                        <div className="page-sub">
                            {jobs.length > 0
                                ? `${jobs.length} job${jobs.length !== 1 ? "s" : ""} tracked · ${counts["Applied"] ?? 0} applied · ${counts["Interview"] ?? 0} in interview`
                                : "No jobs saved yet — head to the dashboard to find matches."}
                        </div>

                        {/* Pipeline bar */}
                        {jobs.length > 0 && (
                            <div className="pipe-bar">
                                {STAGES.map((s) => {
                                    const pct = (counts[s] ?? 0) / jobs.length;
                                    return (
                                        <div key={s} className="pipe-seg" style={{ flex: pct || 0.01, background: STAGE_CONFIG[s].dot, opacity: pct > 0 ? 1 : 0.15 }} />
                                    );
                                })}
                            </div>
                        )}

                        {/* Filter tabs */}
                        <div className="filter-row">
                            {(["All", ...STAGES] as const).map((s) => (
                                <button key={s} className={`ftab ${statusFilter === s ? "on" : ""}`} onClick={() => setStatusFilter(s)}>
                                    {s !== "All" && (
                                        <span style={{ width: 7, height: 7, borderRadius: "50%", background: statusFilter === s ? "#f7f5f2" : STAGE_CONFIG[s as Stage].dot, display: "inline-block", flexShrink: 0 }} />
                                    )}
                                    <span className="ftab-label">{s}</span>
                                    <span className="ftab-count">{s === "All" ? jobs.length : (counts[s] ?? 0)}</span>
                                </button>
                            ))}
                        </div>

                        {/* Content */}
                        {loading ? (
                            <div style={{ padding: "3rem", textAlign: "center", color: "#9a9a92", fontSize: "0.85rem" }}>
                                Loading your saved jobs…
                            </div>
                        ) : filteredJobs.length === 0 ? (
                            <div className="empty">
                                <span className="empty-icon">⊡</span>
                                <div style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.25rem", marginBottom: "0.5rem" }}>
                                    {statusFilter === "All" ? "Nothing saved yet" : `No jobs in "${statusFilter}"`}
                                </div>
                                <div style={{ fontSize: "0.83rem", color: "#8a8a82", marginBottom: "1.5rem" }}>
                                    {statusFilter === "All"
                                        ? "Go back to the dashboard, search for jobs, and save the ones you like."
                                        : "Try a different filter or update job statuses from the list."}
                                </div>
                                {statusFilter === "All" && <a href="/" className="btn-p">Go to dashboard →</a>}
                            </div>
                        ) : view === "list" ? (

                            /* ── LIST VIEW ── */
                            <div>
                                <div style={{ fontSize: "0.75rem", color: "#9a9a92", marginBottom: "0.85rem" }}>
                                    Showing {filteredJobs.length} job{filteredJobs.length !== 1 ? "s" : ""}
                                    {statusFilter !== "All" && ` · filtered by ${statusFilter}`}
                                </div>
                                {filteredJobs.map((job) => {
                                    const stage = getStage(job);
                                    const cfg = STAGE_CONFIG[stage];
                                    const skills = skillsList(job);
                                    const isExp = expandedId === job.id;
                                    const score = job.match_score || 0;
                                    const scoreColor = getMatchColor(score);
                                    const C = 2 * Math.PI * 19;
                                    const dash = (score / 100) * C;

                                    return (
                                        <div key={job.id} className="jcard">
                                            <div className="jcard-top">
                                                {/* Match ring */}
                                                <div className="ring-wrap">
                                                    <svg width="50" height="50" viewBox="0 0 50 50">
                                                        <circle cx="25" cy="25" r="19" fill="none" stroke="#ede9e4" strokeWidth="3.5" />
                                                        <circle cx="25" cy="25" r="19" fill="none" stroke={scoreColor} strokeWidth="3.5"
                                                            strokeDasharray={`${dash} ${C}`} strokeLinecap="round" />
                                                    </svg>
                                                    <div className="ring-label" style={{ color: scoreColor }}>{score}%</div>
                                                </div>

                                                {/* Info */}
                                                <div className="jcard-info">
                                                    <div style={{ display: "flex", gap: "0.35rem", alignItems: "center", flexWrap: "wrap" }}>
                                                        {job.commitment && <span className="tag">{job.commitment}</span>}
                                                        <span className="badge" style={{ background: cfg.bg, color: cfg.color }}>
                                                            <span style={{ width: 6, height: 6, borderRadius: "50%", background: cfg.dot, display: "inline-block" }} />
                                                            {stage}
                                                        </span>
                                                    </div>
                                                    <div className="jtitle">{job.title || "Untitled position"}</div>
                                                    <div className="jmeta">
                                                        {job.company && <span>🏢 {job.company}</span>}
                                                        {job.location && <span>📍 {job.location}</span>}
                                                        <span>🆔 {job.id}</span>
                                                    </div>
                                                </div>

                                                {/* Controls */}
                                                <div className="jcard-ctrl">
                                                    <select
                                                        className="stsel"
                                                        value={stage}
                                                        onChange={(e) => updateStatus(job.id, e.target.value)}
                                                        disabled={updatingId === job.id}
                                                    >
                                                        {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                                                    </select>

                                                    <button
                                                        className="btn-g"
                                                        style={{ padding: "0.42rem 0.65rem", fontSize: "0.75rem" }}
                                                        onClick={() => setExpandedId(isExp ? null : job.id)}
                                                        title={isExp ? "Collapse" : "Expand"}
                                                    >
                                                        {isExp ? "▲" : "▼"}
                                                    </button>

                                                    <a
                                                        href={`/application-prep/${job.id}`}
                                                        className="btn-g"
                                                        style={{ padding: "0.42rem 0.85rem" }}
                                                    >
                                                        Prepare
                                                    </a>

                                                    {job.absolute_url && (
                                                        <a href={`/application-prep/${job.id}`} className="bcard-link">
                                                            Prepare application →
                                                        </a>
                                                    )}

                                                    <button
                                                        className="btn-x"
                                                        onClick={() => deleteJob(job.id)}
                                                        disabled={deletingId === job.id}
                                                        title="Remove"
                                                    >
                                                        {deletingId === job.id ? "…" : "✕"}
                                                    </button>
                                                </div>
                                            </div>

                                            {isExp && (
                                                <div className="jcard-exp">
                                                    <div style={{ flex: 1, minWidth: 160 }}>
                                                        <div style={{ fontSize: "0.62rem", letterSpacing: "0.1em", textTransform: "uppercase", color: "#9a9a92", marginBottom: "0.5rem" }}>
                                                            Matched skills
                                                        </div>
                                                        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                                                            {skills.length > 0
                                                                ? skills.map((s) => <span key={s} className="skill">{s}</span>)
                                                                : <span style={{ fontSize: "0.78rem", color: "#9a9a92" }}>No skills data</span>}
                                                        </div>
                                                    </div>
                                                    <div style={{ flex: 1, minWidth: 160 }}>
                                                        <div style={{ fontSize: "0.62rem", letterSpacing: "0.1em", textTransform: "uppercase", color: "#9a9a92", marginBottom: "0.5rem" }}>
                                                            Notes
                                                        </div>
                                                        <div style={{ fontSize: "0.8rem", color: "#5a5a52", fontStyle: job.notes ? "normal" : "italic" }}>
                                                            {job.notes || "No notes added."}
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>

                        ) : (

                            /* ── BOARD VIEW ── */
                            <div className="board">
                                {STAGES.map((stage) => {
                                    const cfg = STAGE_CONFIG[stage];
                                    const cols = jobs.filter((j) => getStage(j) === stage);
                                    return (
                                        <div key={stage} className="bcol">
                                            <div className="bcol-head">
                                                <span className="bcol-title" style={{ color: cfg.color }}>{stage}</span>
                                                <span className="bcol-cnt">{cols.length}</span>
                                            </div>
                                            {cols.length === 0 ? (
                                                <div style={{ textAlign: "center", padding: "1.25rem 0.5rem", fontSize: "0.72rem", color: "#b8b4ae" }}>Empty</div>
                                            ) : cols.map((job) => {
                                                const score = job.match_score || 0;
                                                const scoreColor = getMatchColor(score);
                                                return (
                                                    <div key={job.id} className="bcard">
                                                        <div className="bcard-title">{job.title || "Untitled"}</div>
                                                        <div className="bcard-co">
                                                            {[job.company, job.location].filter(Boolean).join(" · ") || "—"}
                                                        </div>
                                                        <div className="bcard-foot">
                                                            <span className="bcard-score" style={{ color: scoreColor }}>{score}%</span>
                                                            <div style={{ display: "flex", alignItems: "center", gap: "0.3rem" }}>
                                                                <select
                                                                    className="bcard-sel"
                                                                    value={stage}
                                                                    onChange={(e) => updateStatus(job.id, e.target.value)}
                                                                    disabled={updatingId === job.id}
                                                                >
                                                                    {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                                                                </select>
                                                                <button
                                                                    className="btn-x"
                                                                    onClick={() => deleteJob(job.id)}
                                                                    disabled={deletingId === job.id}
                                                                    style={{ fontSize: "0.72rem", padding: "0.15rem 0.3rem" }}
                                                                >
                                                                    {deletingId === job.id ? "…" : "✕"}
                                                                </button>
                                                            </div>
                                                        </div>
                                                        {job.absolute_url && (
                                                            <a href={job.absolute_url} target="_blank" rel="noreferrer" className="bcard-link">
                                                                Open listing →
                                                            </a>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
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