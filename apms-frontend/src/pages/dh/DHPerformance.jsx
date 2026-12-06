import { useState } from "react";
import { Pencil, RefreshCw, Send } from "lucide-react";
import api from "../../api/axios";
import useApi, { apiError } from "../../lib/useApi";
import { useAcademic } from "../../context/AcademicContext";
import { num } from "../../lib/format";
import { STANDINGS, gwaText, rateText } from "../../lib/performance";
import PerformanceSummary from "../../components/PerformanceSummary";
import {
  Button, Card, Empty, Field, Loading, LockedPeriod, Notice, NumberInput, PageHeader, PagerNav, Req, SectionTitle, StatusBadge,
  TextArea, usePager,
} from "../../components/ui";

const blank = () => ({ passing: "", failing: "", incomplete: "", dropped: "", average_gwa: "", latin_honors: "", notes: "" });
const n = (v) => Number(v || 0);

// Department Head: one Academic Performance report per program per period.
// Same flow as Enrollment: DH -> Dean -> VPAA -> President.
export default function DHPerformance() {
  const { activePeriod } = useAcademic();
  const { data: rows, loading, reload } = useApi("/student-performance");
  const [form, setForm] = useState(blank());
  const [editId, setEditId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const history = [...rows].sort((a, b) => b.id - a.id);
  const pager = usePager(history, 5);

  const total = STANDINGS.reduce((t, s) => t + n(form[s.key]), 0);
  const rate = total ? (n(form.passing) / total) * 100 : null;
  const gwa = Number(form.average_gwa);
  const gwaOk = form.average_gwa !== "" && gwa >= 1 && gwa <= 5;
  const honorsOk = n(form.latin_honors) <= n(form.passing);

  const mine = activePeriod ? rows.find((r) => r.academic_period_id === activePeriod.id) : null;
  const showForm = !!activePeriod && (!mine || editId === mine.id);
  const canSubmit = showForm && !busy && total > 0 && gwaOk && honorsOk;

  const reset = () => { setForm(blank()); setEditId(null); setError(""); };

  const startEdit = (row) => {
    setEditId(row.id); setSuccess(""); setError("");
    setForm({
      passing: String(row.passing ?? 0), failing: String(row.failing ?? 0),
      incomplete: String(row.incomplete ?? 0), dropped: String(row.dropped ?? 0),
      average_gwa: row.average_gwa ? Number(row.average_gwa).toFixed(2) : "",
      latin_honors: String(row.latin_honors ?? 0), notes: row.notes ?? "",
    });
    window.scrollTo?.(0, 0);
  };

  const submit = async () => {
    setBusy(true); setError(""); setSuccess("");
    const payload = {
      academic_period_id: activePeriod.id,
      passing: n(form.passing), failing: n(form.failing), incomplete: n(form.incomplete), dropped: n(form.dropped),
      average_gwa: gwa, latin_honors: n(form.latin_honors), notes: form.notes || null,
    };
    try {
      if (editId) {
        await api.put(`/student-performance/${editId}`, payload);
        setSuccess("Academic performance report corrected and resubmitted to your Dean.");
      } else {
        await api.post("/student-performance", payload);
        setSuccess("Academic performance report submitted to your Dean.");
      }
      reset();
      reload();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader crumb="Academic Performance" title="Academic Performance"
        subtitle="Submit your program's end-of-term academic performance: student standings, average GWA and honor students." />

      {success && <Notice kind="success">{success}</Notice>}

      {!activePeriod && !loading && (
        <Card><Notice kind="error">There is no active academic period. Ask the System Admin to set one.</Notice></Card>
      )}

      {showForm && (
        <Card>
          <h2 className="ap-card-title mb-1">{editId ? "Correct & Resubmit" : "New Submission"}</h2>
          <p className="ap-hint mb-4" style={{ marginTop: 0 }}>
            Count every student of your program <strong>once</strong>, by their overall standing at the end of the term.
            A student with both a failing grade and an INC goes under "With failing grade(s)". Fields marked <Req /> are required.
          </p>
          {error && <div className="mb-4"><Notice kind="error">{error}</Notice></div>}
          {editId && mine?.rejection_reason && (
            <div className="mb-4"><Notice kind="error">Returned: {mine.rejection_reason}</Notice></div>
          )}
          <div className="ap-form-grid">
            <LockedPeriod period={activePeriod} />
            {STANDINGS.map((s) => (
              <Field key={s.key} label={s.label} hint={s.hint} required htmlFor={`perf-${s.key}`}>
                <NumberInput id={`perf-${s.key}`} value={form[s.key]} onChange={(v) => set(s.key, v)} />
              </Field>
            ))}
            <Field label="Average GWA of the program" required htmlFor="perf-gwa"
              hint={form.average_gwa !== "" && !gwaOk ? "Must be between 1.00 and 5.00." : "From 1.00 (highest) to 5.00, e.g. 2.15."}>
              <input id="perf-gwa" type="number" step="0.01" min="1" max="5" className="ap-input" placeholder="e.g. 2.15"
                value={form.average_gwa} onChange={(e) => set("average_gwa", e.target.value)} />
            </Field>
            <Field label="Honor students (Dean's List / with honors)" required htmlFor="perf-honors"
              hint={honorsOk ? "Cannot be more than the students who passed all subjects." : "Too many: cannot be more than the students who passed all subjects."}>
              <NumberInput id="perf-honors" value={form.latin_honors} onChange={(v) => set("latin_honors", v)} />
            </Field>
            <div className="span-2">
              <div className="ap-locked">
                <p className="ap-locked-main">
                  Total: {num(total)} student{total === 1 ? "" : "s"} · Passing rate: {rateText(rate)}
                  {gwaOk ? ` · Average GWA: ${gwaText(gwa)}` : ""}
                </p>
                <p className="ap-hint">Worked out automatically from the numbers above.</p>
              </div>
            </div>
            <Field label="Notes (optional)" className="span-2">
              <TextArea value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Add any notes here…" />
            </Field>
          </div>
          <div className="ap-form-actions">
            <Button icon={Send} onClick={submit} disabled={!canSubmit}>
              {busy ? "Saving…" : editId ? "Resubmit to Dean" : "Submit Academic Performance"}
            </Button>
            <Button variant="ghost" icon={RefreshCw} onClick={editId ? reset : () => setForm(blank())}>
              {editId ? "Cancel" : "Reset Form"}
            </Button>
          </div>
        </Card>
      )}

      {mine && editId !== mine.id && (
        <Card>
          <div className="flex items-start justify-between gap-4 flex-wrap mb-4">
            <div>
              <h2 className="ap-card-title">This period's submission</h2>
              <p className="ap-card-sub">
                {activePeriod.school_year.replace("-", "–")} · {activePeriod.semester} Semester · <StatusBadge status={mine.status} viewer="dh" />
              </p>
            </div>
            {mine.status === "rejected" && <Button icon={Pencil} onClick={() => startEdit(mine)}>Correct &amp; Resubmit</Button>}
          </div>
          <div className="mb-4">
            {mine.status === "rejected"
              ? <Notice kind="error">Returned by your Dean or the VPAA: {mine.rejection_reason ?? "no reason given"}</Notice>
              : <Notice kind="info">{mine.status === "approved" ? "Approved. This report is final and view-only." : "Submitted. It is view-only while it is being reviewed."}</Notice>}
          </div>
          <PerformanceSummary report={mine} />
          {mine.notes && <p className="ap-hint mt-3">Notes: {mine.notes}</p>}
        </Card>
      )}

      <Card>
        <SectionTitle title="Your academic performance reports" subtitle="Newest first." right={<PagerNav pager={pager} label="reports" />} />
        {loading ? <Loading /> : rows.length === 0 ? <Empty>No academic performance reports yet.</Empty> : (
          <div className="ap-table-wrap">
            <table className="ap-table">
              <thead>
                <tr>{["Period", "Students", "Passing Rate", "Average GWA", "Honor Students", "Status"].map((h) => <th key={h} className="py-3 px-4">{h}</th>)}</tr>
              </thead>
              <tbody>
                {pager.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 strong">{r.academic_period?.school_year?.replace("-", "–")} · {r.academic_period?.semester}</td>
                    <td className="py-3 px-4">{num(r.total_students)}</td>
                    <td className="py-3 px-4">{rateText(r.passing_rate)}</td>
                    <td className="py-3 px-4">{gwaText(r.average_gwa)}</td>
                    <td className="py-3 px-4">{num(r.latin_honors)}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={r.status} viewer="dh" />
                      {r.status === "rejected" && <p className="ap-hint" style={{ color: "#9b1c40" }}>{r.rejection_reason}</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
