import DocumentLabel from "../../../components/DocumentLabel/DocumentLabel";
import GuidanceNote from "../../../components/GuidanceNote/GuidanceNote";
import useRefreshLoading from "../../../hooks/useRefreshLoading";
import { selectedPlanningBudgets } from "../../../utils/budgetRevisions";
import { appFetch as fetch } from "../../../utils/appFetch";
import { sumDecimals, reportingTotals } from "../../../utils/budgetCalculations";
import React, { useEffect, useState } from "react";
import { FiBriefcase, FiCreditCard, FiFileText, FiPenTool, FiTrendingUp, FiUsers } from "react-icons/fi";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BASE_URL } from "../../../config/api";
import styles from "./ProjectSnapshot.module.scss";
import useMediaQuery from "../../../hooks/useMediaQuery";
import ErrorBanner from "../../../components/ErrorBanner/ErrorBanner";

const emptySnapshot = {
  reportingBudgetSek: "0.000",
  reportingTotals: [],
  recipients: 0,
  partners: 0,
  transactions: 0,
  paymentOrders: 0,
  signatures: 0,
  documents: 0,
  recipientNames: [],
  partnerNames: [],
  documentNames: [],
};

const asArray = (value) => (Array.isArray(value) ? value : []);
const CHART_COLORS = [
  "var(--color-primary)",
  "var(--color-primary-hover)",
  "var(--color-primary-dark)",
  "color-mix(in srgb, var(--color-primary) 68%, var(--color-success))",
  "color-mix(in srgb, var(--color-primary) 70%, var(--color-warning))",
  "color-mix(in srgb, var(--color-primary) 72%, var(--color-danger))",
  "color-mix(in srgb, var(--color-primary) 58%, var(--color-text-secondary))",
];

export const getParticipantNames = (participants = [], employees = []) => {
  const employeeNames = new Map(
    asArray(employees).map((employee) => {
      const id = employee.id ?? employee.employeeId;
      const fullName = [employee.firstName, employee.lastName].filter(Boolean).join(" ");
      const label =
        employee.employeeName || employee.fullName || employee.name ||
        fullName || employee.email || `Employee #${id} · Name unavailable`;
      return [
        String(id),
        label,
      ];
    })
  );

  return asArray(participants).map((participant) => {
    const employeeId = participant.employeeId ?? participant.employee?.id;
    return employeeNames.get(String(employeeId)) ||
      (employeeId == null ? "Employee" : `Employee #${employeeId} · Name unavailable`);
  });
};

export const summarizeParticipantRoles = (participants = [], positions = []) => {
  const positionNames = new Map(
    asArray(positions).map((position) => {
      const id = position.id ?? position.positionId;
      const label = position.positionName || position.name || position.title || `Role #${id}`;
      return [String(id), label];
    })
  );

  const counts = new Map();
  asArray(participants).forEach((participant) => {
    const positionId = participant.positionId ?? participant.position?.id;
    const role = participant.positionName || participant.position?.positionName ||
      participant.position?.name || participant.position?.title ||
      positionNames.get(String(positionId)) ||
      (positionId == null ? "Unassigned" : `Role #${positionId}`);
    counts.set(role, (counts.get(role) || 0) + 1);
  });

  return Array.from(counts, ([name, value]) => ({ name, value }))
    .sort((left, right) => right.value - left.value || left.name.localeCompare(right.name));
};

export const getParticipantDetails = (participants = [], employees = [], positions = []) => {
  const names = getParticipantNames(participants, employees);
  const positionNames = new Map(
    asArray(positions).map((position) => [
      String(position.id ?? position.positionId),
      position.positionName || position.name || position.title ||
        `Role #${position.id ?? position.positionId}`,
    ])
  );

  return asArray(participants).map((participant, index) => {
    const positionId = participant.positionId ?? participant.position?.id;
    const role = participant.positionName || participant.position?.positionName ||
      participant.position?.name || participant.position?.title ||
      positionNames.get(String(positionId)) ||
      (positionId == null ? "Unassigned" : `Role #${positionId}`);
    return {
      id: participant.id ?? participant.employeeProjectId ?? `${names[index]}-${index}`,
      name: names[index],
      role,
    };
  });
};

export const summarizeProjectSnapshot = ({
  costDetails = [], recipients = [], relations = [], transactions = [],
  paymentOrders = [], signatures = [], documents = [], organizationOptions = [],
}) => {
  const organizationNames = new Map(
    asArray(organizationOptions).map((organization) => [
      String(organization.id ?? organization.organizationId),
      organization.name ?? organization.organizationName,
    ])
  );
  const getOrganizationName = (organizationId) =>
    organizationNames.get(String(organizationId)) ||
    (organizationId == null ? "Organization" : `Organization #${organizationId} · Name unavailable`);

  return ({
  reportingTotals: reportingTotals(asArray(costDetails)),
  reportingBudgetSek: sumDecimals(asArray(costDetails).map((row) => row.amountReportingCurrency)),
  recipients: asArray(recipients).length,
  partners: asArray(relations).length,
  transactions: asArray(transactions).length,
  paymentOrders: asArray(paymentOrders).length,
  signatures: asArray(signatures).length,
  documents: asArray(documents).length,
  recipientNames: asArray(recipients).map((recipient) => {
    const directName = recipient.recipientName ?? recipient.name;
    if (directName) return directName;
    const organizationId = recipient.organizationId ?? recipient.organization?.id;
    return organizationId
      ? getOrganizationName(organizationId)
      : recipient.id ?? recipient.recipientId
        ? `Recipient #${recipient.id ?? recipient.recipientId}`
        : "Recipient";
  }),
  partnerNames: asArray(relations).map((relation) => {
    const directName = relation.organizationName ?? relation.organization?.organizationName;
    if (directName) return directName;
    return getOrganizationName(relation.organizationId ?? relation.organization?.id);
  }),
  documentNames: asArray(documents).map(
    (document) => document.documentName ?? document.name ??
      (document.id == null ? "Document" : `Document #${document.id} · Name unavailable`)
  ),
});
};

const ActivityTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  const details = asArray(item.details);
  const visibleDetails = details.slice(0, 8);
  const remaining = Math.max(0, details.length - visibleDetails.length);

  return (
    <div className={styles.tooltipBox}>
      <div className={styles.tooltipTitle}>{item.name}</div>
      <div className={styles.tooltipCount}>{item.value} record{item.value === 1 ? "" : "s"}</div>
      {visibleDetails.length > 0 && (
        <ul className={styles.tooltipList}>
          {visibleDetails.map((detail, index) => <li key={`${detail}-${index}`}>{item.documents ? <DocumentLabel>{detail}</DocumentLabel> : detail}</li>)}
        </ul>
      )}
      {remaining > 0 && <div className={styles.tooltipMore}>+{remaining} more…</div>}
    </div>
  );
};

const ProjectSnapshot = ({
  projectId,
  projectName,
  participants = [],
  employees = [],
  positions = [],
}) => {
  const isPhone = useMediaQuery("(max-width: 700px)");
  const [snapshot, setSnapshot] = useState(emptySnapshot);
  const [, setLoading, loading] = useRefreshLoading(true, projectId);
  const [error, setError] = useState("");
  const [revisionRefresh, setRevisionRefresh] = useState(0);
  useEffect(() => { const refresh = () => setRevisionRefresh(n => n + 1); window.addEventListener("budget-revisions-changed", refresh); window.addEventListener("focus", refresh); return () => { window.removeEventListener("budget-revisions-changed", refresh); window.removeEventListener("focus", refresh); }; }, []);

  useEffect(() => {
    if (!projectId) {
      setSnapshot(emptySnapshot);
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    const token = localStorage.getItem("authToken");
    const headers = {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };

    const fetchList = async (path) => {
      const response = await fetch(`${BASE_URL}${path}`, {
        headers,
        signal: controller.signal,
      });
      if (response.status === 204) return [];
      if (!response.ok) throw new Error(`Could not load ${path}`);
      return asArray(await response.json());
    };

    const loadSnapshot = async () => {
      setLoading(true);
      setError("");
      try {
        const [planning, transactions, paymentOrders, recipients, signatures, documents, allRelations, organizationOptions, currencyOptions] =
          await Promise.all([
            fetch(`${BASE_URL}/api/projects/${projectId}/budget-planning-basis`, { headers, signal: controller.signal }).then(async response => { if (!response.ok) throw new Error("Planning basis unavailable"); return selectedPlanningBudgets(await response.json()); }),
            fetchList(`/api/transactions/project/${projectId}`),
            fetchList(`/api/payment-orders/project/${projectId}`),
            fetchList(`/api/recipients/by-project/${projectId}`),
            fetchList(`/api/signatures/by-project/${projectId}`),
            fetchList(`/api/documents/project/${projectId}`),
            fetchList("/api/project-organizations/active"),
            fetchList("/api/organizations/active/options"),
            fetchList("/api/currencies/active"),
          ]);

        const costDetailGroups = await Promise.all(
          planning.budgets.map((budget) =>
            fetchList(`/api/cost-details/by-budget/${budget.id ?? budget.budgetId}`).then((rows) => rows.map((row) => ({ ...row, reportingCurrencyLabel: `${currencyOptions.find((currency) => String(currency.id) === String(budget.reportingCurrencySekId))?.name || "Currency"} (#${budget.reportingCurrencySekId ?? "unknown"})` })))
          )
        );
        const relations = allRelations.filter(
          (relation) => String(relation.projectId) === String(projectId)
        );

        setSnapshot({ ...summarizeProjectSnapshot({
          costDetails: costDetailGroups.flat(), recipients, relations, transactions,
          paymentOrders, signatures, documents,
          organizationOptions,
        }), planningUnavailable: planning.unavailable });
      } catch (loadError) {
        if (loadError.name !== "AbortError") {
          console.error("Failed to load project snapshot:", loadError);
          setError("Project statistics could not be loaded.");
          setSnapshot(emptySnapshot);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    loadSnapshot();
    return () => controller.abort();
  }, [projectId, revisionRefresh, setLoading]);

  const cards = [
    { label: "Reporting budget", value: snapshot.planningUnavailable ? "Unavailable / incomplete" : (snapshot.reportingTotals || []).map(({ currency, amount }) => `${amount} ${currency}`).join(" / ") || "0.000", hint: snapshot.planningUnavailable ? `${snapshot.planningUnavailable} planning basis unavailable; select a current plan for each revision family.` : "Selected plans and standalone budgets; not a financial balance", icon: FiTrendingUp },
    { label: "Recipients", value: snapshot.recipients, hint: "Project beneficiaries", icon: FiUsers },
    { label: "Partners", value: snapshot.partners, hint: "Linked organizations", icon: FiBriefcase },
    { label: "Transactions", value: snapshot.transactions, hint: "Funding transactions", icon: FiCreditCard },
    { label: "Payment orders", value: snapshot.paymentOrders, hint: "Payment records", icon: FiFileText },
    { label: "Signatures", value: snapshot.signatures, hint: "Approval records", icon: FiPenTool },
  ];

  const chartData = [
    { name: "Recipients", value: snapshot.recipients, details: snapshot.recipientNames },
    { name: "Partners", value: snapshot.partners, details: snapshot.partnerNames },
    { name: "Transactions", value: snapshot.transactions },
    { name: "Payments", value: snapshot.paymentOrders },
    { name: "Signatures", value: snapshot.signatures },
    { name: "Documents", value: snapshot.documents, documents: true, details: snapshot.documentNames },
  ].map((item, index) => ({
    ...item,
    color: CHART_COLORS[index % CHART_COLORS.length],
  }));

  const participantRoles = summarizeParticipantRoles(participants, positions).map(
    (role, index) => ({
      ...role,
      color: CHART_COLORS[index % CHART_COLORS.length],
    })
  );
  const participantDetails = getParticipantDetails(participants, employees, positions);

  return (
    <section className={styles.snapshot} aria-labelledby="project-snapshot-title">
      <div className={styles.sectionHeader}>
        <div>
          <h3 id="project-snapshot-title" className={styles.sectionTitle}>Project snapshot</h3>
          <p className={styles.sectionSubtitle}>
            Current operational overview for {projectName || `project #${projectId}`}.
          </p>
        </div>
        <span className={styles.liveLabel}>Live project data</span>
      </div>

      {loading && <div className={styles.loadingSkeleton} aria-label="Loading project statistics" />}
      {!loading && error && (
        <ErrorBanner message={error} onDismiss={() => setError("")} />
      )}

      {!loading && !error && <>
        <div className={styles.kpiGrid}>
          {cards.map(({ label, value, hint, icon: Icon }) => (
            <article data-mobile-tile={label} key={label} className={styles.kpiCard}>
              <div className={styles.iconWrap}><Icon /></div>
              <div className={styles.kpiContent}>
                <span className={styles.kpiLabel}>{label}</span>
                <strong className={styles.kpiValue}>{value}</strong>
                <span className={styles.kpiHint}>{hint}</span>
              </div>
            </article>
          ))}
        </div>

        <div className={styles.chartGrid}>
          <div data-mobile-tile="Operational activity" className={styles.chartCard}>
            <div className={styles.chartTitle}>Operational activity</div>
<GuidanceNote data-tile-description="">Compare counts of records in this project. These counts show recorded activity, not confirmed delivery or financial totals.</GuidanceNote>
            <div className={styles.chartSubtitle}>Record counts across the selected project</div>
            <div className={styles.chartWrap}>
              <ResponsiveContainer width="100%" height={isPhone ? Math.max(280, chartData.length * 60) : 300}>
                <BarChart data={chartData} layout={isPhone ? "vertical" : "horizontal"} margin={isPhone ? { top: 8, right: 16, left: 0, bottom: 8 } : { top: 16, right: 20, left: 0, bottom: 60 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={isPhone} horizontal={!isPhone} />
                  {isPhone ? <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} /> : <XAxis dataKey="name" interval={0} angle={-20} textAnchor="end" height={60} tick={{ fontSize: 12 }} />}
                  {isPhone ? <YAxis type="category" dataKey="name" width={110} interval={0} tick={{ fontSize: 12 }} tickFormatter={name => name.length > 15 ? `${name.slice(0, 14)}…` : name} /> : <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />}
                  <Tooltip content={<ActivityTooltip />} cursor={{ fill: "rgba(61, 133, 198, 0.08)" }} />
                  <Bar dataKey="value" name="Records" radius={isPhone ? [0, 8, 8, 0] : [8, 8, 0, 0]}>
                    {chartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            {isPhone && <ul aria-label="Operational activity counts">{chartData.map(entry => <li key={entry.name}>{entry.name}: {entry.value}</li>)}</ul>}
          </div>

          <div data-mobile-tile="Project participants" className={styles.chartCard}>
            <div className={styles.chartTitle}>Project participants</div>
<GuidanceNote data-tile-description="">See how the project’s participants are distributed across their recorded roles.</GuidanceNote>
            <div className={styles.chartSubtitle}>Participants grouped by role</div>
            {participantRoles.length > 0 ? (
              <>
                <div className={styles.participantChartContent}>
                  <div>
                    <div className={styles.donutWrap}>
                      <ResponsiveContainer width="100%" height={210}>
                        <PieChart>
                          <Pie
                            data={participantRoles}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={58}
                            outerRadius={86}
                            paddingAngle={2}
                          >
                            {participantRoles.map((entry) => (
                              <Cell key={entry.name} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(value, name) => [`${value} participant${value === 1 ? "" : "s"}`, name]} />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className={styles.donutTotal} aria-label={`${participants.length} participants`}>
                        <strong>{participants.length}</strong>
                        <span>Participants</span>
                      </div>
                    </div>
                    <ul className={styles.roleLegend}>
                      {participantRoles.map((role) => (
                        <li key={role.name}>
                          <span className={styles.legendDot} style={{ backgroundColor: role.color }} />
                          <span className={styles.legendName}>{role.name}</span>
                          <strong>{role.value}</strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className={styles.participantList}>
                    <div className={styles.participantListTitle}>Team members</div>
                    <ul>
                      {participantDetails.map((participant) => (
                        <li key={participant.id}>
                          <strong>{participant.name}</strong>
                          <span>{participant.role}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </>
            ) : (
              <div className={styles.emptyChart}>No participants added</div>
            )}
          </div>
        </div>
      </>}
    </section>
  );
};

export default ProjectSnapshot;
