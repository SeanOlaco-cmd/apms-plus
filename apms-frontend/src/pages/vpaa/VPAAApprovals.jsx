import ApprovalList from "../../components/ApprovalList";

export default function VPAAApprovals() {
  return (
    <ApprovalList viewer="vpaa" basePath="/vpaa/approvals" title="Approval of Submitted Reports"
      subtitle="Give final approval to the enrollment, retention and academic performance reports the Deans have approved." />
  );
}