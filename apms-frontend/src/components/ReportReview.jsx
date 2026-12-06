import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowLeftRight, ArrowRight, Check, ClipboardCheck, UserMinus, X } from "lucide-react";
import api from "../api/axios";
import useApi, { apiError } from "../lib/useApi";
import { isMajor, programName } from "../lib/academic";
import EnrollmentGrid from "./EnrollmentGrid";
import PerformanceSummary from "./PerformanceSummary";
import RetentionProfile from "./RetentionProfile";
import { profileText } from "../lib/retention";
import { formatDate, num } from "../lib/format";
import { countTypes } from "./RetentionTiles";
import {
  Button, Card, Field, Loading, LockedPeriod, Notice, PageHeader, PagerNav, Req, StatusBadge, Tile, TileGrid, TypeBadge,
  usePager,
} from "./ui";

// Read-only view of one submitted report with the approve / return controls.
// viewer "dean" acts on `pending` reports, viewer "vpaa" on `dean_approved` ones.
export default function ReportReview({ viewer, backPath }) {
  const { kind, id } = useParams();
  const navigate = useNavigate();
  const isRetention = kind === "retention";
  const isPerformance = kind === "performance";
  const base = isRetention ? `/retention-reports/${id}` : isPerformance ? `/student-performance/${id}` : `/enrollment/${id}`;
  const { data: report, loading, error } = useApi(base, { initial: null });

  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const actionable = !!report && (viewer === "vpaa" ? report.status === "dean_approved" : report.status === "pending");

  const decide = async (approve) => {
    if (!approve && !reason.trim()) { setErr("Please enter a reason before returning it."); return; }
    setBusy(true); setErr("");
    try {
      await api.put(`${base}/${viewer === "vpaa" ? "vpaa-review" : "review"}`, {
        status: approve ? (viewer === "vpaa" ? "approved" : "dean_approved") : "rejected",
        rejection_reason: approve ? undefined : reason.trim(),
      });
      navigate(backPath);
    } catch (e) {
      setErr(apiError(e));
      setBusy(false);
    }
  };

  const program = report?.program;
  const period = report?.academic_period;
  const records = report?.records ?? [];
  const c = countTypes(records);
  const programText = program ? programName(program) : "";
  const pager = usePager(records, 5);
  // The VPAA gets no names or personal details, only the totals in report.profile.
  const showsPeople = records.some((r) => "student_name" in r);

  return (
    <>
      <PageHeader crumb="Approval of Reports" onBack={() => navigate(backPath)} showYear={false}
        title="Review Submission"
        subtitle={report
          ? `${isRetention ? `Retention${report.batch > 1 ? ` (batch ${report.batch})` : ""}` : isPerformance ? "Academic Performance" : "Enrollment Data"} · ${programText} · ${period?.school_year?.replace("-", "–")} · ${period?.semester} Sem · submitted by Dept. Head, ${program?.code} on ${formatDate(report.created_at)}`
          : ""}
        right={report && (actionable
          ? <span className="ap-badge b-pending">Pending review</span>
          : <StatusBadge status={report.status} viewer={viewer} />)} />

      {loading && <Card><Loading /></Card>}
      {error && <Notice kind="error">{error}</Notice>}

      {report && isPerformance && (
        <Card>
          <h2 className="ap-card-title mb-4">Submitted Academic Performance</h2>
          <div className="ap-form-grid">
            <LockedPeriod period={period} />
            <div className="span-2">
              <PerformanceSummary report={report} />
            </div>
            <Field label="Notes from department head" className="span-2">
              <textarea className="ap-textarea" readOnly value={report.notes ?? ""} />
            </Field>
          </div>
        </Card>
      )}

      {report && !isRetention && !isPerformance && (
        <Card>
          <h2 className="ap-card-title mb-4">Submitted Enrollment Data</h2>
          <div className="ap-form-grid">
            <LockedPeriod period={period} />
            <div className="span-2">
              <p className="ap-label">New and old students per year level</p>
              <EnrollmentGrid values={report} />
            </div>

            <Field label="Notes from department head" className="span-2">
              <textarea className="ap-textarea" readOnly value={report.notes ?? ""} />
            </Field>
          </div>
        </Card>
      )}

      {report && isRetention && (
        <>
          <Card>
            <TileGrid min="9.5rem">
              <Tile icon={ClipboardCheck} tone="blue" label="Total Records" value={num(records.length)} note="submitted this semester" />
              <Tile icon={UserMinus} tone="red" label="Dropped" value={num(c.dropped)} note={`${c.dropped} record${c.dropped === 1 ? "" : "s"}`} />
              <Tile icon={ArrowLeft} tone="green" label="Transferee In" value={num(c.transferee_in)} note={`${c.transferee_in || "no"} record${c.transferee_in === 1 ? "" : "s"}`} />
              <Tile icon={ArrowRight} tone="lavender" label="Transferee Out" value={num(c.transferee_out)} note={`${c.transferee_out || "no"} record${c.transferee_out === 1 ? "" : "s"}`} />
              <Tile icon={ArrowLeftRight} tone="orange" label="Shiftee In" value={num(c.shiftee_in)} note={`${c.shiftee_in || "no"} record${c.shiftee_in === 1 ? "" : "s"}`} />
              <Tile icon={ArrowRight} tone="lavender" label="Shiftee Out" value={num(c.shiftee_out)} note={`${c.shiftee_out || "no"} record${c.shiftee_out === 1 ? "" : "s"}`} />
            </TileGrid>
          </Card>
          {report.profile?.count > 0 && (
            <Card>
              <RetentionProfile profile={report.profile}
                subtitle={showsPeople ? undefined : "Totals and averages only. Student names and personal details stay with the Dean and the Department Head."} />
            </Card>
          )}
          <Card>
            <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
              <h2 className="ap-card-title">Records in this report ({num(records.length)})</h2>
              <PagerNav pager={pager} label="records" />
            </div>
            <div className="ap-table-wrap">
              <table className="ap-table">
                <thead>
                  <tr>
                    {[...(showsPeople ? ["Name", "Student No."] : ["#"]), isMajor(program) ? "Major" : "Program", "Type", "Reason", "Date",
                      ...(showsPeople ? ["Student details"] : [])].map((h) => <th key={h} className="py-3 px-4">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {pager.rows.map((r, i) => (
                    <tr key={r.id}>
                      {showsPeople ? (
                        <>
                          <td className="py-3 px-4 strong">{r.student_name}</td>
                          <td className="py-3 px-4">{r.student_no}</td>
                        </>
                      ) : <td className="py-3 px-4 strong">{pager.from + i}</td>}
                      <td className="py-3 px-4">{programText}</td>
                      <td className="py-3 px-4"><TypeBadge type={r.type} /></td>
                      <td className="py-3 px-4">{r.reason}</td>
                      <td className="py-3 px-4">{formatDate(r.record_date)}</td>
                      {showsPeople && <td className="py-3 px-4" style={{ minWidth: "16rem" }}>{profileText(r)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {report && (
        <Card>
          {err && <div className="mb-3"><Notice kind="error">{err}</Notice></div>}
          {actionable ? (
            <>
              <label className="ap-label" htmlFor="reject-reason">
                Reason for returning<Req /> <span style={{ fontWeight: 400 }}>(required only if returning it)</span>
              </label>
              <input id="reject-reason" className="ap-input" value={reason} onChange={(e) => setReason(e.target.value)}
                placeholder="Add feedback for the department head…" />
              <div className="ap-form-actions">
                <div className="flex gap-3">
                  <Button icon={Check} onClick={() => decide(true)} disabled={busy}>Approve</Button>
                  <Button variant="reject" icon={X} onClick={() => decide(false)} disabled={busy}>Return</Button>
                </div>
                <Button variant="ghost" icon={ArrowLeft} onClick={() => navigate(backPath)}>Back to reports</Button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-3">
                <StatusBadge status={report.status} viewer={viewer} />
                {report.status === "rejected" && <span>Returned: {report.rejection_reason}</span>}
                {report.status !== "rejected" && <span>This report has already been reviewed.</span>}
              </div>
              <Button variant="ghost" icon={ArrowLeft} onClick={() => navigate(backPath)}>Back to reports</Button>
            </div>
          )}
        </Card>
      )}
    </>
  );
}