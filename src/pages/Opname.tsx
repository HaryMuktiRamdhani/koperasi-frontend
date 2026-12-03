import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  AlertCircle,
  Activity,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Eye,
  History,
  LoaderCircle,
  PackageCheck,
  Plus,
  RefreshCw,
  Save,
  Search,
  UserCog,
  X,
} from "../components/icons";
import api from "../services/api";
import PageHeader from "../components/PageHeader";
import { useLanguage } from "../context/LanguageContext";
import { getStoredRole } from "../utils/permissions";

type SessionStatus =
  | "draft"
  | "in_progress"
  | "pending_review"
  | "revision_required"
  | "completed"
  | "cancelled";

interface StaffOption {
  id: string;
  name: string;
  role?: string;
  isActive?: boolean;
}

interface ItemOption {
  id: string;
  name: string;
  stock: number;
  status: string;
}

interface SessionItem {
  id: string;
  itemId: string;
  systemStock: number;
  systemStockAtCount: number | null;
  stockVersionAtCount: number | null;
  physicalStock: number | null;
  difference: number | null;
  assignedUserId: string | null;
  assignedAt: string | null;
  countedByUserId: string | null;
  countedAt: string | null;
  varianceReason: string | null;
  notes: string | null;
  countStatus: "pending" | "counted";
  item?: { id: string; name: string; imageUrl: string | null; stock: number };
  assignedStaff?: StaffOption | null;
  assignmentActor?: StaffOption | null;
  counter?: StaffOption | null;
}

interface SessionParticipant {
  id: string;
  userId: string;
  status: "active" | "completed" | "removed";
  user?: StaffOption;
  completedAt: string | null;
}

interface StockSession {
  id: string;
  sessionNumber: string;
  title: string;
  opnameDate: string;
  scopeType: "all" | "selected";
  status: SessionStatus;
  notes: string | null;
  reviewNotes: string | null;
  createdAt: string;
  items: SessionItem[];
  participants: SessionParticipant[];
  creator?: StaffOption;
  finalizer?: StaffOption;
  finalizedAt: string | null;
  startedAt: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  starter?: StaffOption;
  submitter?: StaffOption;
  reviewer?: StaffOption;
  countSummary?: CountSummary;
}

interface CountSummary {
  total: number;
  counted: number;
  pending: number;
}

interface SubmitDialogState {
  type: "success" | "error";
  message: string;
  pendingCount?: number;
}

interface LegacyOpname {
  id: string;
  systemStock: number;
  physicalStock: number;
  difference: number;
  opnameDate: string;
  Item?: { id: string; name: string };
  User?: { id: string; name: string };
}

interface CountDraft {
  physicalStock: string;
  varianceReason: string;
  notes: string;
}

interface AuditEvent {
  id: string;
  eventType: string;
  createdAt: string;
  previousData: Record<string, unknown> | null;
  newData: Record<string, unknown> | null;
  actor?: StaffOption | null;
  item?: { id: string; name: string } | null;
}

interface AuditPage {
  data: AuditEvent[];
  total: number;
  limit: number;
  offset: number;
}

interface StaffSummary {
  sessions: number;
  assigned: number;
  counted: number;
  pending: number;
}

interface FinalizedHistoryRecord {
  id: string;
  eventType: string;
  previousData: Record<string, unknown> | null;
  newData: Record<string, unknown> | null;
  actor?: StaffOption | null;
  item?: { id: string; name: string } | null;
  StockOpnameSession: {
    id: string;
    sessionNumber: string;
    title: string;
    opnameDate: string;
    finalizedAt: string | null;
    finalizer?: StaffOption | null;
  };
  sessionItem: {
    id: string;
    systemStockAtCount: number | null;
    physicalStock: number | null;
    difference: number | null;
    countedByUserId: string | null;
    countedAt: string | null;
    varianceReason: string | null;
    notes: string | null;
    counter?: StaffOption | null;
  };
}

interface FinalizedHistoryPage {
  data: FinalizedHistoryRecord[];
  total: number;
  limit: number;
  offset: number;
}

const HISTORY_PAGE_SIZE = 20;

const auditEventLabels: Record<string, string> = {
  session_created: "Sesi dibuat",
  session_updated: "Detail sesi diperbarui",
  assignment_changed: "Penugasan barang diubah",
  session_started: "Sesi dimulai",
  count_saved: "Penghitungan disimpan",
  count_revised: "Hasil penghitungan diperbarui",
  session_submitted: "Sesi dikirim untuk pemeriksaan",
  revision_requested: "Revisi diminta",
  stock_adjusted: "Stok direkonsiliasi",
  session_finalized: "Sesi difinalisasi",
  session_cancelled: "Sesi dibatalkan",
};

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-100 dark:border-[#263449] dark:bg-[#111c2e] dark:text-slate-100 dark:focus:ring-teal-900/40";

const statusLabels: Record<SessionStatus, string> = {
  draft: "Draft",
  in_progress: "Sedang berjalan",
  pending_review: "Menunggu pemeriksaan",
  revision_required: "Perlu revisi",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

const statusClasses: Record<SessionStatus, string> = {
  draft:
    "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  in_progress:
    "bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
  pending_review:
    "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  revision_required:
    "bg-orange-100 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300",
  completed:
    "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300",
  cancelled: "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300",
};

function todayValue() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function getErrorMessage(error: unknown, fallback: string) {
  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error &&
    typeof error.response === "object" &&
    error.response !== null &&
    "data" in error.response &&
    typeof error.response.data === "object" &&
    error.response.data !== null &&
    "message" in error.response.data &&
    typeof error.response.data.message === "string"
  ) {
    return error.response.data.message;
  }
  return fallback;
}

function getPendingCount(error: unknown) {
  if (
    typeof error !== "object" ||
    error === null ||
    !("response" in error) ||
    typeof error.response !== "object" ||
    error.response === null ||
    !("data" in error.response) ||
    typeof error.response.data !== "object" ||
    error.response.data === null ||
    !("pendingCount" in error.response.data) ||
    typeof error.response.data.pendingCount !== "number"
  ) {
    return undefined;
  }
  return error.response.data.pendingCount;
}

function isCompleteCount(item: SessionItem) {
  const physicalStock = item.physicalStock;
  const systemStockAtCount = item.systemStockAtCount;
  const difference = item.difference;
  return (
    item.countStatus === "counted" &&
    physicalStock !== null &&
    Number.isInteger(physicalStock) &&
    physicalStock >= 0 &&
    physicalStock <= 2147483647 &&
    systemStockAtCount !== null &&
    Number.isInteger(systemStockAtCount) &&
    systemStockAtCount >= 0 &&
    systemStockAtCount <= 2147483647 &&
    difference !== null &&
    Number.isInteger(difference) &&
    difference === physicalStock - systemStockAtCount &&
    item.stockVersionAtCount !== null &&
    Number.isInteger(item.stockVersionAtCount) &&
    item.stockVersionAtCount >= 0 &&
    Boolean(item.countedByUserId) &&
    Boolean(item.countedAt) &&
    (difference === 0 || Boolean(item.varianceReason?.trim()))
  );
}

function formatAuditValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number") return new Intl.NumberFormat("id-ID").format(value);
  if (typeof value === "boolean") return value ? "Ya" : "Tidak";
  return String(value);
}

function getAuditStatusLabel(value: unknown) {
  return typeof value === "string" && value in statusLabels
    ? statusLabels[value as SessionStatus]
    : formatAuditValue(value);
}

function getAuditIcon(eventType: string) {
  if (eventType === "stock_adjusted") return PackageCheck;
  if (eventType === "assignment_changed") return UserCog;
  if (eventType === "session_finalized") return CheckCircle2;
  if (eventType === "revision_requested") return RefreshCw;
  return ClipboardCheck;
}

function getAuditDescription(event: AuditEvent) {
  const before = event.previousData || {};
  const after = event.newData || {};
  if (event.eventType === "assignment_changed") {
    return `Petugas: ${formatAuditValue(before.name)} → ${formatAuditValue(after.name)}.`;
  }
  if (event.eventType === "count_saved" || event.eventType === "count_revised") {
    return `Stok fisik ${formatAuditValue(after.physicalStock)} unit; selisih ${formatAuditValue(after.difference)} unit.`;
  }
  if (event.eventType === "stock_adjusted") {
    return `Penyesuaian ${formatAuditValue(after.quantityDelta)} unit; stok akhir ${formatAuditValue(after.stock)} unit.`;
  }
  if (event.eventType === "session_finalized") {
    return `${formatAuditValue(after.finalizedItemCount)} barang berhasil diproses.`;
  }
  if (event.eventType === "revision_requested") {
    return typeof after.reviewNotes === "string" && after.reviewNotes
      ? `Alasan revisi: ${after.reviewNotes}`
      : "Sesi dikembalikan untuk diperbaiki.";
  }
  if (typeof after.title === "string") return after.title;
  if (typeof after.notes === "string" && after.notes) return after.notes;
  return "Perubahan tersimpan pada sesi Stock Opname.";
}

function getAuditChanges(event: AuditEvent) {
  const before = event.previousData || {};
  const after = event.newData || {};
  const changes: { label: string; before?: unknown; after?: unknown }[] = [];
  const add = (key: string, label: string) => {
    if (key in before || key in after) {
      changes.push({ label, before: before[key], after: after[key] });
    }
  };

  if (event.eventType === "stock_adjusted") {
    changes.push(
      { label: "Stok sistem saat hitung", after: after.systemStockAtCount },
      { label: "Stok fisik", after: after.physicalStock },
      { label: "Pergerakan selama sesi", after: after.movementDelta },
      { label: "Penyesuaian stok", after: after.quantityDelta },
      { label: "Stok sebelum finalisasi", before: before.stock },
      { label: "Stok akhir", after: after.stock },
    );
    return changes;
  }

  if (event.eventType === "assignment_changed") {
    changes.push(
      { label: "Petugas sebelumnya", before: before.name },
      { label: "Petugas saat ini", after: after.name },
    );
    return changes;
  }

  if (
    event.eventType === "session_started" ||
    event.eventType === "session_submitted" ||
    event.eventType === "session_finalized" ||
    event.eventType === "session_cancelled"
  ) {
    add("status", "Status sesi");
    if (event.eventType === "session_finalized") {
      add("finalizedItemCount", "Barang yang difinalisasi");
    }
    return changes;
  }

  if (event.eventType === "count_saved" || event.eventType === "count_revised") {
    add("physicalStock", "Stok fisik");
    add("difference", "Selisih");
    add("varianceReason", "Alasan selisih");
    add("notes", "Catatan petugas");
    return changes;
  }

  const labels: Record<string, string> = {
    title: "Nama sesi",
    sessionNumber: "Nomor sesi",
    opnameDate: "Tanggal pelaksanaan",
    scopeType: "Cakupan barang",
    itemCount: "Jumlah barang",
    reviewNotes: "Catatan pemeriksaan",
    notes: "Catatan",
  };
  Object.entries(labels).forEach(([key, label]) => add(key, label));
  return changes;
}

function Opname() {
  const { formatDate } = useLanguage();
  const canManage = getStoredRole() === "admin";
  const [sessions, setSessions] = useState<StockSession[]>([]);
  const [legacyHistory, setLegacyHistory] = useState<LegacyOpname[]>([]);
  const [items, setItems] = useState<ItemOption[]>([]);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [historyStaff, setHistoryStaff] = useState<StaffOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [legacyError, setLegacyError] = useState("");
  const [legacyOpen, setLegacyOpen] = useState(false);
  const [legacyLoaded, setLegacyLoaded] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeType, setNoticeType] = useState<"success" | "error">("success");
  const [submitDialog, setSubmitDialog] =
    useState<SubmitDialogState | null>(null);
  const [staffSummary, setStaffSummary] = useState<StaffSummary | null>(null);
  const [staffSummaryLoading, setStaffSummaryLoading] = useState(false);
  const [staffSummaryError, setStaffSummaryError] = useState("");
  const [history, setHistory] = useState<FinalizedHistoryRecord[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const [historyFromDate, setHistoryFromDate] = useState("");
  const [historyToDate, setHistoryToDate] = useState("");
  const [historyStaffId, setHistoryStaffId] = useState("");
  const [historyVariance, setHistoryVariance] = useState("all");
  const [historyPage, setHistoryPage] = useState(0);
  const [historyDetailId, setHistoryDetailId] = useState("");
  const historyRequestId = useRef(0);
  const [selectedSession, setSelectedSession] = useState<StockSession | null>(
    null,
  );
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitInProgress = useRef(false);
  const [countDrafts, setCountDrafts] = useState<Record<string, CountDraft>>(
    {},
  );
  const [revisionNotes, setRevisionNotes] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState("");
  const [createDate, setCreateDate] = useState(todayValue());
  const [createScope, setCreateScope] = useState<"all" | "selected">("all");
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [createNotes, setCreateNotes] = useState("");
  const [createError, setCreateError] = useState("");
  const [sessionSearch, setSessionSearch] = useState("");
  const [sessionStatusFilter, setSessionStatusFilter] = useState("all");
  const [itemSearch, setItemSearch] = useState("");
  const [countFilter, setCountFilter] = useState("all");
  const [varianceFilter, setVarianceFilter] = useState("all");

  function showNotice(message: string, type: "success" | "error" = "success") {
    setNoticeType(type);
    setNotice(message);
  }

  const activeItems = useMemo(
    () => items.filter((item) => item.status === "Aktif"),
    [items],
  );

  async function loadSessions(showLoading = false) {
    if (showLoading) setLoading(true);
    try {
      const response = await api.get<StockSession[]>("/stock-opname/sessions");
      setSessions(response.data);
      setPageError("");
    } catch (error) {
      console.error("Gagal mengambil sesi Stock Opname", error);
      setPageError(
        getErrorMessage(error, "Sesi Stock Opname gagal dimuat."),
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadLegacyHistory() {
    try {
      const response = await api.get<LegacyOpname[]>("/stock-opname");
      setLegacyHistory(response.data);
      setLegacyError("");
      setLegacyLoaded(true);
    } catch (error) {
      console.error("Gagal mengambil riwayat opname lama", error);
      setLegacyError("Riwayat opname sebelumnya gagal dimuat.");
    }
  }

  async function loadStaffSummary() {
    if (canManage) return;
    if (!staffSummary) setStaffSummaryLoading(true);
    setStaffSummaryError("");
    try {
      const response = await api.get<StaffSummary>(
        "/stock-opname/sessions/staff-summary",
      );
      setStaffSummary(response.data);
    } catch (error) {
      console.error("Gagal mengambil statistik Stock Opname staff", error);
      setStaffSummaryError(
        getErrorMessage(error, "Statistik tugas staff gagal dimuat."),
      );
    } finally {
      setStaffSummaryLoading(false);
    }
  }

  async function loadFinalizedHistory(page = historyPage) {
    if (!canManage) return;
    const requestId = ++historyRequestId.current;
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const response = await api.get<FinalizedHistoryPage>(
        "/stock-opname/history",
        {
          params: {
            limit: HISTORY_PAGE_SIZE,
            offset: page * HISTORY_PAGE_SIZE,
            search: historySearch.trim() || undefined,
            fromDate: historyFromDate || undefined,
            toDate: historyToDate || undefined,
            staffId: historyStaffId || undefined,
            variance: historyVariance,
          },
        },
      );
      if (requestId !== historyRequestId.current) return;
      setHistory(response.data.data);
      setHistoryTotal(response.data.total);
    } catch (error) {
      if (requestId !== historyRequestId.current) return;
      console.error("Gagal mengambil riwayat hasil Stock Opname", error);
      setHistoryError(
        getErrorMessage(error, "Riwayat hasil Stock Opname gagal dimuat."),
      );
    } finally {
      if (requestId === historyRequestId.current) setHistoryLoading(false);
    }
  }

  async function loadDetail(sessionId: string) {
    setDetailLoading(true);
    try {
      const response = await api.get<{ data?: StockSession } | StockSession>(
        `/stock-opname/sessions/${sessionId}`,
      );
      const session =
        "data" in response.data && response.data.data
          ? response.data.data
          : (response.data as StockSession);
      setSelectedSession(session);
      setAuditOpen(false);
      setAuditEvents([]);
      setAuditTotal(0);
      setAuditError("");
      setCountDrafts((current) => {
        const next = { ...current };
        session.items.forEach((item) => {
          if (!next[item.id]) {
            next[item.id] = {
              physicalStock:
                item.physicalStock === null ? "" : String(item.physicalStock),
              varianceReason: item.varianceReason || "",
              notes: item.notes || "",
            };
          }
        });
        return next;
      });
      setRevisionNotes(session.reviewNotes || "");
      if (!canManage) void loadStaffSummary();
    } catch (error) {
      console.error("Gagal mengambil detail sesi", error);
      showNotice(getErrorMessage(error, "Detail sesi gagal dimuat."), "error");
      setSelectedSession(null);
    } finally {
      setDetailLoading(false);
    }
  }

  async function loadAuditHistory(sessionId: string, append = false) {
    setAuditLoading(true);
    setAuditError("");
    try {
      const offset = append ? auditEvents.length : 0;
      const response = await api.get<AuditPage>(
        `/stock-opname/sessions/${sessionId}/audit`,
        { params: { limit: 100, offset } },
      );
      setAuditEvents((current) =>
        append ? [...current, ...response.data.data] : response.data.data,
      );
      setAuditTotal(response.data.total);
    } catch (error) {
      console.error("Gagal mengambil riwayat sesi Stock Opname", error);
      setAuditError(
        getErrorMessage(error, "Riwayat aktivitas gagal dimuat."),
      );
    } finally {
      setAuditLoading(false);
    }
  }

  async function loadReferenceData() {
    try {
      const itemResponse = await api.get<ItemOption[]>("/items");
      setItems(itemResponse.data);
    } catch (error) {
      console.error("Gagal mengambil daftar barang", error);
      setCreateError(getErrorMessage(error, "Daftar barang gagal dimuat."));
    }

    if (canManage) {
      try {
        const staffResponse = await api.get<StaffOption[]>("/users", {
          params: { role: "staff" },
        });
        setHistoryStaff(staffResponse.data);
        setStaff(staffResponse.data.filter((user) => user.isActive));
      } catch (error) {
        console.error("Gagal mengambil daftar petugas", error);
        setPageError(getErrorMessage(error, "Daftar staff gagal dimuat."));
      }
    }
  }

  useEffect(() => {
    void loadSessions(true);
    if (canManage) {
      void loadReferenceData();
    } else {
      void loadStaffSummary();
    }
  }, []);

  useEffect(() => {
    if (!canManage) return;
    const timer = window.setTimeout(
      () => void loadFinalizedHistory(historyPage),
      250,
    );
    return () => window.clearTimeout(timer);
  }, [
    canManage,
    historyPage,
    historySearch,
    historyFromDate,
    historyToDate,
    historyStaffId,
    historyVariance,
  ]);

  useEffect(() => {
    if (canManage) return;
    let lastRefreshAt = 0;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastRefreshAt < 5_000) return;
      lastRefreshAt = Date.now();
      void loadSessions();
      void loadStaffSummary();
    };
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [canManage]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const summary = useMemo(
    () => ({
      total: sessions.length,
      active: sessions.filter((session) =>
        ["in_progress", "revision_required"].includes(session.status),
      ).length,
      review: sessions.filter((session) => session.status === "pending_review")
        .length,
      completed: sessions.filter((session) => session.status === "completed")
        .length,
    }),
    [sessions],
  );
  const dashboardTiles = canManage
    ? [
        { label: "Semua sesi", value: summary.total },
        { label: "Sedang berjalan", value: summary.active },
        { label: "Perlu pemeriksaan", value: summary.review },
        { label: "Selesai", value: summary.completed },
      ]
    : [
        {
          label: "Sesi diikuti",
          value:
            staffSummaryLoading && !staffSummary
              ? "…"
              : staffSummary?.sessions ?? "—",
        },
        {
          label: "Barang ditugaskan",
          value:
            staffSummaryLoading && !staffSummary
              ? "…"
              : staffSummary?.assigned ?? "—",
        },
        {
          label: "Sudah dihitung",
          value:
            staffSummaryLoading && !staffSummary
              ? "…"
              : staffSummary?.counted ?? "—",
        },
        {
          label: "Belum dihitung",
          value:
            staffSummaryLoading && !staffSummary
              ? "…"
              : staffSummary?.pending ?? "—",
        },
      ];
  const filteredSessions = useMemo(
    () =>
      sessions.filter((session) => {
        const matchesSearch = `${session.title} ${session.sessionNumber}`
          .toLowerCase()
          .includes(sessionSearch.trim().toLowerCase());
        return (
          matchesSearch &&
          (sessionStatusFilter === "all" ||
            session.status === sessionStatusFilter)
        );
      }),
    [sessions, sessionSearch, sessionStatusFilter],
  );
  const filteredItems = useMemo(() => {
    if (!selectedSession) return [];
    return selectedSession.items.filter((item) => {
      const matchesSearch = `${item.item?.name || ""} ${item.assignedStaff?.name || ""}`
        .toLowerCase()
        .includes(itemSearch.trim().toLowerCase());
      const matchesCount =
        countFilter === "all" ||
        (isCompleteCount(item) ? "counted" : "pending") === countFilter;
      const hasVariance =
        isCompleteCount(item) &&
        item.difference !== null &&
        item.difference !== 0;
      const matchesVariance =
        varianceFilter === "all" ||
        (varianceFilter === "variance" && hasVariance) ||
        (varianceFilter === "no_variance" &&
          isCompleteCount(item) &&
          item.difference === 0);
      return matchesSearch && matchesCount && matchesVariance;
    });
  }, [selectedSession, itemSearch, countFilter, varianceFilter]);

  async function refreshAfterAction(
    sessionId?: string,
    refreshFinalizedHistory = false,
  ) {
    if (canManage && refreshFinalizedHistory) setHistoryPage(0);
    const refreshRequests = [loadSessions()];
    if (canManage && refreshFinalizedHistory) {
      refreshRequests.push(loadFinalizedHistory(0));
    } else if (!canManage) {
      refreshRequests.push(loadStaffSummary());
    }
    await Promise.all(refreshRequests);
    if (sessionId) await loadDetail(sessionId);
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (!createTitle.trim()) {
      setCreateError("Nama sesi wajib diisi.");
      return;
    }
    if (createScope === "selected" && selectedItemIds.length === 0) {
      setCreateError("Pilih minimal satu barang.");
      return;
    }

    setBusy(true);
    setCreateError("");
    try {
      const response = await api.post<{ data: StockSession }>(
        "/stock-opname/sessions",
        {
          title: createTitle.trim(),
          opnameDate: createDate,
          scopeType: createScope,
          itemIds: createScope === "selected" ? selectedItemIds : [],
          notes: createNotes.trim(),
        },
      );
      setCreateOpen(false);
      setCreateTitle("");
      setCreateDate(todayValue());
      setCreateScope("all");
      setSelectedItemIds([]);
      setCreateNotes("");
      await Promise.all([
        loadSessions(),
        loadDetail(response.data.data.id),
      ]);
      showNotice("Sesi Stock Opname berhasil dibuat.");
    } catch (error) {
      console.error("Gagal membuat sesi Stock Opname", error);
      setCreateError(getErrorMessage(error, "Sesi gagal dibuat."));
    } finally {
      setBusy(false);
    }
  }

  async function updateAssignments() {
    if (!selectedSession) return;
    setBusy(true);
    try {
      const response = await api.put<{ data: StockSession }>(
        `/stock-opname/sessions/${selectedSession.id}/assignments`,
        {
          assignments: selectedSession.items.map((item) => ({
            itemId: item.itemId,
            userId: item.assignedUserId,
          })),
        },
      );
      setSelectedSession(response.data.data);
      await loadSessions();
      showNotice("Penugasan staff berhasil disimpan.");
    } catch (error) {
      console.error("Gagal menyimpan penugasan", error);
      showNotice(getErrorMessage(error, "Penugasan gagal disimpan."), "error");
    } finally {
      setBusy(false);
    }
  }

  async function saveCount(event: FormEvent, item: SessionItem) {
    event.preventDefault();
    if (!selectedSession) return;
    const draft = countDrafts[item.id];
    if (!draft || draft.physicalStock.trim() === "") {
      showNotice("Masukkan jumlah stok fisik.", "error");
      return;
    }
    const physicalStock = Number(draft.physicalStock);
    if (!Number.isInteger(physicalStock) || physicalStock < 0) {
      showNotice("Stok fisik harus berupa angka bulat 0 atau lebih.", "error");
      return;
    }

    setBusy(true);
    try {
      const response = await api.post<{ data: StockSession }>(
        `/stock-opname/sessions/${selectedSession.id}/items/${item.itemId}/count`,
        {
          physicalStock,
          varianceReason: draft.varianceReason.trim(),
          notes: draft.notes.trim(),
        },
      );
      setSelectedSession(response.data.data);
      await Promise.all([loadSessions(), loadStaffSummary()]);
      showNotice("Hasil hitung barang berhasil disimpan.");
    } catch (error) {
      console.error("Gagal menyimpan hasil hitung", error);
      showNotice(getErrorMessage(error, "Hasil hitung gagal disimpan."), "error");
    } finally {
      setBusy(false);
    }
  }

  async function runSessionAction(
    action: string,
    successMessage: string,
    body: Record<string, unknown> = {},
  ) {
    if (
      !selectedSession ||
      (action === "submit" &&
        (submitInProgress.current || busy))
    ) {
      return;
    }
    if (action === "submit") submitInProgress.current = true;
    setBusy(true);
    try {
      const response = await api.post<{ data?: StockSession }>(
        `/stock-opname/sessions/${selectedSession.id}/${action}`,
        body,
      );
      if (action === "submit") {
        const submittedSession = response.data.data;
        if (!submittedSession || submittedSession.status !== "pending_review") {
          throw new Error("Backend belum mengonfirmasi status pemeriksaan.");
        }
        setSelectedSession(submittedSession);
        setSessions((current) =>
          current.map((session) =>
            session.id === submittedSession.id
              ? { ...session, ...submittedSession, items: session.items }
              : session,
          ),
        );
        await Promise.all([loadSessions(), loadStaffSummary()]);
        setSubmitDialog({
          type: "success",
          message:
            "Seluruh hasil penghitungan berhasil dikirim kepada admin untuk diperiksa.",
        });
        return;
      }
      await refreshAfterAction(
        selectedSession.id,
        action === "finalize",
      );
      showNotice(successMessage);
    } catch (error) {
      console.error(`Gagal menjalankan aksi sesi: ${action}`, error);
      if (action === "submit") {
        setSubmitDialog({
          type: "error",
          message: getErrorMessage(
            error,
            "Pengiriman belum berhasil. Silakan coba lagi.",
          ),
          pendingCount: getPendingCount(error),
        });
        return;
      }
      const errorMessage = getErrorMessage(
        error,
        "Aksi sesi gagal diproses.",
      );
      showNotice(errorMessage, "error");
    } finally {
      if (action === "submit") submitInProgress.current = false;
      setBusy(false);
    }
  }

  function updateAssignment(itemId: string, userId: string) {
    setSelectedSession((current) =>
      current
        ? {
            ...current,
            items: current.items.map((item) =>
              item.itemId === itemId
                ? { ...item, assignedUserId: userId || null }
                : item,
            ),
          }
        : current,
    );
  }

  function updateCountDraft(
    itemId: string,
    field: keyof CountDraft,
    value: string,
  ) {
    setCountDrafts((current) => ({
      ...current,
      [itemId]: {
        ...(current[itemId] || {
          physicalStock: "",
          varianceReason: "",
          notes: "",
        }),
        [field]: value,
      },
    }));
  }

  const progress = (session: StockSession, useSessionSummary = false) => {
    if (useSessionSummary && session.countSummary) {
      return {
        counted: session.countSummary.counted,
        total: session.countSummary.total,
      };
    }
    const counted = session.items.filter(isCompleteCount).length;
    return { counted, total: session.items.length };
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Opname"
        description="Kelola sesi, penugasan penghitung, dan pemeriksaan stok koperasi."
        icon={ClipboardCheck}
      />

      {notice && (
        <div
          role={noticeType === "error" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-lg border px-4 py-3 text-sm ${
            noticeType === "error"
              ? "border-red-200 bg-red-50 text-red-800 dark:border-red-900/70 dark:bg-red-950/30 dark:text-red-200"
              : "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-900/70 dark:bg-teal-950/30 dark:text-teal-200"
          }`}
        >
          {noticeType === "error" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {dashboardTiles.map((tile) => (
          <div
            key={tile.label}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#263449] dark:bg-[#111c2e]"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-[#a7b4c7]">
              {tile.label}
            </p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-100">
              {tile.value}
            </p>
          </div>
        ))}
      </div>
      {staffSummaryError && !canManage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-300"
        >
          <span>{staffSummaryError}</span>
          <button
            type="button"
            onClick={() => void loadStaffSummary()}
            className="font-semibold underline"
          >
            Coba lagi
          </button>
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-[#263449] dark:bg-[#111c2e]">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 dark:border-[#263449] sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-slate-900 dark:text-slate-100">
              Sesi Stock Opname
            </h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-[#a7b4c7]">
              {canManage
                ? "Buat sesi, tetapkan staff, lalu tinjau dan finalisasi hasil."
                : "Daftar sesi dan barang yang ditugaskan kepada Anda."}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                void loadSessions(true);
                if (!canManage) void loadStaffSummary();
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#263449] dark:text-slate-200 dark:hover:bg-[#1b2a3d]"
            >
              <RefreshCw className="h-4 w-4" />
              Muat ulang
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setCreateError("");
                  setCreateOpen(true);
                  void loadReferenceData();
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
              >
                <Plus className="h-4 w-4" />
                Buat sesi
              </button>
            )}
          </div>
        </div>

        {pageError && (
          <div className="flex items-center justify-between gap-3 border-b border-red-100 bg-red-50 px-5 py-3 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/20 dark:text-red-300">
            <span>{pageError}</span>
            <button
              type="button"
              onClick={() => {
                void loadSessions(true);
                if (!canManage) void loadStaffSummary();
              }}
              className="font-semibold underline"
            >
              Coba lagi
            </button>
          </div>
        )}

        <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-3 dark:border-[#263449] sm:flex-row">
          <label className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={sessionSearch}
              onChange={(event) => setSessionSearch(event.target.value)}
              placeholder="Cari nama atau nomor sesi"
              className={`${inputClass} pl-9`}
            />
          </label>
          <select
            value={sessionStatusFilter}
            onChange={(event) => setSessionStatusFilter(event.target.value)}
            aria-label="Filter status sesi"
            className={`${inputClass} sm:w-56`}
          >
            <option value="all">Semua status</option>
            {Object.entries(statusLabels).map(([status, label]) => (
              <option key={status} value={status}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-190 text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-[#1b2a3d] dark:text-[#a7b4c7]">
              <tr>
                <th className="px-5 py-3">Sesi</th>
                <th className="px-5 py-3">Tanggal</th>
                <th className="px-5 py-3">Progress</th>
                <th className="px-5 py-3">Petugas</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#263449]">
              {filteredSessions.map((session) => {
                const currentProgress = progress(session, true);
                const participants = session.participants
                  .filter((participant) =>
                    ["active", "completed"].includes(participant.status),
                  )
                  .map((participant) => participant.user?.name)
                  .filter(Boolean);
                return (
                  <tr
                    key={session.id}
                    className="hover:bg-teal-50/60 dark:hover:bg-teal-950/10"
                  >
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {session.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-[#a7b4c7]">
                        {session.sessionNumber}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-slate-600 dark:text-[#a7b4c7]">
                      {formatDate(session.opnameDate)}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-teal-600"
                            style={{
                              width: `${
                                currentProgress.total
                                  ? (currentProgress.counted /
                                      currentProgress.total) *
                                    100
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                        <span className="text-xs text-slate-600 dark:text-[#a7b4c7]">
                          {currentProgress.counted}/{currentProgress.total}
                        </span>
                      </div>
                    </td>
                    <td className="max-w-48 px-5 py-4 text-slate-600 dark:text-[#a7b4c7]">
                      {participants.length
                        ? participants.join(", ")
                        : "Belum ditetapkan"}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClasses[session.status]}`}
                      >
                        {statusLabels[session.status]}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <button
                        type="button"
                        onClick={() => void loadDetail(session.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-teal-800 hover:bg-teal-50 dark:border-[#263449] dark:text-teal-300 dark:hover:bg-teal-950/30"
                      >
                        <Eye className="h-4 w-4" />
                        Buka
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!loading && filteredSessions.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-12 text-center text-sm text-slate-500 dark:text-[#a7b4c7]"
                  >
                    {sessions.length
                      ? "Tidak ada sesi yang sesuai dengan pencarian atau filter."
                      : "Belum ada sesi Stock Opname."}
                    {canManage && " Buat sesi pertama untuk memulai."}
                  </td>
                </tr>
              )}
              {loading && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-sm text-slate-500 dark:text-[#a7b4c7]"
                  >
                    <LoaderCircle className="mr-2 inline h-4 w-4 animate-spin" />
                    Memuat sesi...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {detailLoading && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 dark:border-[#263449] dark:bg-[#111c2e] dark:text-[#a7b4c7]">
          <LoaderCircle className="mr-2 inline h-4 w-4 animate-spin" />
          Memuat detail sesi...
        </div>
      )}

      {selectedSession && !detailLoading && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-[#263449] dark:bg-[#111c2e]">
          <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-5 dark:border-[#263449] sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {selectedSession.title}
                </h2>
                <span
                  className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClasses[selectedSession.status]}`}
                >
                  {statusLabels[selectedSession.status]}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-500 dark:text-[#a7b4c7]">
                {selectedSession.sessionNumber} ·{" "}
                {formatDate(selectedSession.opnameDate)} ·{" "}
                {selectedSession.scopeType === "all"
                  ? "Semua barang aktif"
                  : "Barang pilihan"}
              </p>
              {selectedSession.notes && (
                <p className="mt-2 text-sm text-slate-600 dark:text-[#a7b4c7]">
                  {selectedSession.notes}
                </p>
              )}
              {(() => {
                const currentProgress = progress(selectedSession);
                const sessionProgress = progress(selectedSession, true);
                return (
                  <div className="mt-2 space-y-1 text-sm text-slate-600 dark:text-[#a7b4c7]">
                    {!canManage && (
                      <p>
                        Progres tugas Anda: {currentProgress.counted}/
                        {currentProgress.total} barang selesai dihitung.
                      </p>
                    )}
                    <p>
                      Progres seluruh sesi: {sessionProgress.counted}/
                      {sessionProgress.total} barang selesai dihitung.
                    </p>
                  </div>
                );
              })()}
              {!canManage &&
                selectedSession.countSummary &&
                selectedSession.countSummary.pending > 0 && (
                  <p className="mt-2 text-sm font-medium text-amber-700 dark:text-amber-300">
                    Masih ada {selectedSession.countSummary.pending} barang
                    yang belum selesai dihitung di seluruh sesi.
                  </p>
                )}
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-[#a7b4c7]">
                {selectedSession.creator?.name && (
                  <span>Dibuat oleh {selectedSession.creator.name}</span>
                )}
                {selectedSession.starter?.name && (
                  <span>
                    Dimulai oleh {selectedSession.starter.name}
                    {selectedSession.startedAt
                      ? ` · ${new Date(selectedSession.startedAt).toLocaleString()}`
                      : ""}
                  </span>
                )}
                {selectedSession.submitter?.name && (
                  <span>
                    Dikirim oleh {selectedSession.submitter.name}
                    {selectedSession.submittedAt
                      ? ` · ${new Date(selectedSession.submittedAt).toLocaleString()}`
                      : ""}
                  </span>
                )}
                {selectedSession.reviewer?.name && (
                  <span>
                    Diperiksa oleh {selectedSession.reviewer.name}
                    {selectedSession.reviewedAt
                      ? ` · ${new Date(selectedSession.reviewedAt).toLocaleString()}`
                      : ""}
                  </span>
                )}
                {selectedSession.finalizer?.name && (
                  <span>
                    Difinalisasi oleh {selectedSession.finalizer.name}
                    {selectedSession.finalizedAt
                      ? ` · ${new Date(selectedSession.finalizedAt).toLocaleString()}`
                      : ""}
                  </span>
                )}
              </div>
              {selectedSession.reviewNotes && (
                <p className="mt-3 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-800 dark:border-orange-900/50 dark:bg-orange-950/20 dark:text-orange-200">
                  Catatan revisi: {selectedSession.reviewNotes}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedSession(null)}
              aria-label="Tutup detail"
              className="self-end rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#1b2a3d] sm:self-start"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2 border-b border-slate-100 px-5 py-4 dark:border-[#263449]">
            {canManage &&
              ["draft", "in_progress", "revision_required"].includes(
                selectedSession.status,
              ) && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void updateAssignments()}
                  className="inline-flex items-center gap-2 rounded-lg border border-teal-700 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50 dark:text-teal-300 dark:hover:bg-teal-950/30"
                >
                  <Save className="h-4 w-4" />
                  Simpan penugasan
                </button>
                {selectedSession.status === "draft" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runSessionAction(
                        "start",
                        "Sesi dimulai. Staff dapat menginput hasil hitung.",
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" />
                    Mulai sesi
                  </button>
                )}
              </>
            )}
            {["in_progress", "revision_required"].includes(
              selectedSession.status,
            ) &&
              selectedSession.items.length > 0 &&
              selectedSession.items.every(
                isCompleteCount,
              ) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runSessionAction(
                      "submit",
                      "Berhasil dikirim untuk pemeriksaan! Hasil penghitungan sudah diteruskan kepada admin untuk diperiksa.",
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60"
                >
                  {busy ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  {busy ? "Mengirim..." : "Kirim untuk pemeriksaan"}
                </button>
              )}
            {!canManage && selectedSession.status === "pending_review" && (
              <button
                type="button"
                disabled
                aria-live="polite"
                className="inline-flex cursor-default items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-800 disabled:opacity-100 dark:border-teal-900/70 dark:bg-teal-950/30 dark:text-teal-200"
              >
                <CheckCircle2 className="h-4 w-4" />
                Menunggu pemeriksaan admin
              </button>
            )}
            {canManage && selectedSession.status === "pending_review" && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Finalisasi akan menerapkan penyesuaian stok. Lanjutkan?",
                      )
                    ) {
                      void runSessionAction(
                        "finalize",
                        "Sesi difinalisasi dan penyesuaian stok diterapkan.",
                      );
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-green-700 px-3 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50"
                >
                  <Check className="h-4 w-4" />
                  Finalisasi
                </button>
                <div className="flex min-w-65 flex-1 gap-2">
                  <input
                    value={revisionNotes}
                    onChange={(event) => setRevisionNotes(event.target.value)}
                    maxLength={1000}
                    placeholder="Alasan meminta revisi"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    disabled={busy || !revisionNotes.trim()}
                    onClick={() =>
                      void runSessionAction(
                        "request-revision",
                        "Sesi dikembalikan kepada staff untuk revisi.",
                        { notes: revisionNotes },
                      )
                    }
                    className="shrink-0 rounded-lg border border-orange-300 px-3 py-2 text-sm font-semibold text-orange-800 hover:bg-orange-50 disabled:opacity-50 dark:border-orange-900/50 dark:text-orange-300 dark:hover:bg-orange-950/30"
                  >
                    Minta revisi
                  </button>
                </div>
              </>
            )}
            {canManage &&
              !["completed", "cancelled"].includes(selectedSession.status) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm("Batalkan sesi Stock Opname ini?")) {
                      void runSessionAction(
                        "cancel",
                        "Sesi Stock Opname dibatalkan.",
                      );
                    }
                  }}
                  className="ml-auto rounded-lg px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:text-red-300 dark:hover:bg-red-950/30"
                >
                  Batalkan sesi
                </button>
              )}
            {canManage && (
              <button
                type="button"
                disabled={auditLoading}
                onClick={() => {
                  const shouldOpen = !auditOpen;
                  setAuditOpen(shouldOpen);
                  if (shouldOpen) {
                    void loadAuditHistory(selectedSession.id);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#263449] dark:text-slate-200 dark:hover:bg-[#1b2a3d]"
              >
                <Activity className="h-4 w-4" />
                {auditOpen ? "Tutup riwayat" : "Riwayat aktivitas"}
              </button>
            )}
          </div>

          {canManage && auditOpen && (
            <div className="border-b border-slate-100 px-5 py-4 dark:border-[#263449]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                  Riwayat aktivitas ({auditEvents.length}/{auditTotal})
                </h3>
                <button
                  type="button"
                  disabled={auditLoading}
                  onClick={() =>
                    void loadAuditHistory(selectedSession.id)
                  }
                  className="text-sm font-semibold text-teal-800 hover:underline disabled:opacity-50 dark:text-teal-300"
                >
                  Muat ulang
                </button>
              </div>
              {auditError && (
                <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
                  {auditError}
                </p>
              )}
              {auditLoading && (
                <p className="mt-3 text-sm text-slate-500 dark:text-[#a7b4c7]">
                  <LoaderCircle className="mr-2 inline h-4 w-4 animate-spin" />
                  Memuat riwayat...
                </p>
              )}
              {!auditLoading && auditEvents.length === 0 && !auditError && (
                <p className="mt-3 text-sm text-slate-500 dark:text-[#a7b4c7]">
                  Belum ada riwayat aktivitas untuk sesi ini.
                </p>
              )}
              <div className="mt-4 max-h-136 space-y-0 overflow-y-auto pr-1">
                {auditEvents.map((event) => (
                  <article
                    key={event.id}
                    className="relative flex gap-3 pb-5 last:pb-0"
                  >
                    <div className="relative flex w-9 shrink-0 justify-center">
                      <span className="absolute bottom-0 top-9 w-px bg-slate-200 dark:bg-[#263449]" />
                      {(() => {
                        const Icon = getAuditIcon(event.eventType);
                        return (
                          <span className="relative z-10 flex h-9 w-9 items-center justify-center rounded-full border border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-teal-300">
                            <Icon className="h-4 w-4" />
                          </span>
                        );
                      })()}
                    </div>
                    <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-[#263449] dark:bg-[#141f31]">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h4 className="font-semibold text-slate-900 dark:text-slate-100">
                            {auditEventLabels[event.eventType] || event.eventType}
                          </h4>
                          {event.item?.name && (
                            <p className="mt-0.5 text-sm text-slate-600 dark:text-[#a7b4c7]">
                              {event.item.name}
                            </p>
                          )}
                        </div>
                        <time className="text-xs text-slate-500 dark:text-[#a7b4c7]">
                          {new Date(event.createdAt).toLocaleString()}
                        </time>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {event.actor?.name || "Akun tidak tersedia"}
                        </span>
                        {event.actor?.role && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-[#263449] dark:text-slate-300">
                            {event.actor.role === "admin" ? "Admin" : "Staff"}
                          </span>
                        )}
                        {typeof event.newData?.status === "string" &&
                          event.newData.status in statusLabels && (
                            <span
                              className={`rounded-full px-2 py-0.5 font-medium ${
                                statusClasses[
                                  event.newData.status as SessionStatus
                                ]
                              }`}
                            >
                              {getAuditStatusLabel(event.newData.status)}
                            </span>
                          )}
                      </div>
                      <p className="mt-2 text-sm text-slate-600 dark:text-[#a7b4c7]">
                        {getAuditDescription(event)}
                      </p>
                      {(() => {
                        const changes = getAuditChanges(event);
                        if (!changes.length) return null;
                        return (
                          <div className="mt-3 grid gap-2 sm:grid-cols-2">
                            {changes.map((change) => {
                              const value = (entry: unknown) =>
                                change.label === "Status sesi"
                                  ? getAuditStatusLabel(entry)
                                  : formatAuditValue(entry);
                              return (
                                <div
                                  key={change.label}
                                  className="rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-[#1b2a3d]"
                                >
                                  <p className="text-xs font-medium text-slate-500 dark:text-[#a7b4c7]">
                                    {change.label}
                                  </p>
                                  {change.before !== undefined && (
                                    <p className="mt-1 text-slate-600 dark:text-slate-300">
                                      Sebelumnya: {value(change.before)}
                                    </p>
                                  )}
                                  {change.after !== undefined && (
                                    <p className="mt-0.5 font-medium text-slate-800 dark:text-slate-100">
                                      Sesudahnya: {value(change.after)}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                      {(event.previousData || event.newData) && (
                        <details className="mt-3 border-t border-slate-100 pt-2 text-xs dark:border-[#263449]">
                          <summary className="font-medium text-teal-800 dark:text-teal-300">
                            Detail audit tersimpan
                          </summary>
                          <div className="mt-2 grid gap-2 sm:grid-cols-2">
                            {event.previousData && (
                              <pre className="overflow-x-auto rounded-lg bg-slate-50 p-3 text-slate-600 dark:bg-[#1b2a3d] dark:text-slate-300">
                                Sebelumnya{"\n"}
                                {JSON.stringify(event.previousData, null, 2)}
                              </pre>
                            )}
                            {event.newData && (
                              <pre className="overflow-x-auto rounded-lg bg-teal-50/70 p-3 text-slate-700 dark:bg-teal-950/20 dark:text-slate-200">
                                Sesudahnya{"\n"}
                                {JSON.stringify(event.newData, null, 2)}
                              </pre>
                            )}
                          </div>
                        </details>
                      )}
                    </div>
                  </article>
                ))}
              </div>
              {auditEvents.length < auditTotal && (
                <button
                  type="button"
                  disabled={auditLoading}
                  onClick={() =>
                    void loadAuditHistory(selectedSession.id, true)
                  }
                  className="mt-3 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#263449] dark:text-slate-200 dark:hover:bg-[#1b2a3d]"
                >
                  Muat aktivitas sebelumnya
                </button>
              )}
            </div>
          )}

          {canManage && selectedSession.participants.length > 0 && (
            <div className="flex flex-wrap gap-2 border-b border-slate-100 px-5 py-3 dark:border-[#263449]">
              {selectedSession.participants
                .filter((participant) => participant.status !== "removed")
                .map((participant) => {
                  const assignedItems = selectedSession.items.filter(
                    (item) => item.assignedUserId === participant.userId,
                  );
                  const countedItems = assignedItems.filter(
                    isCompleteCount,
                  ).length;
                  return (
                    <div
                      key={participant.id}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-[#263449]"
                    >
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {participant.user?.name || "Staff"}
                      </span>
                      <span className="ml-2 text-slate-500 dark:text-[#a7b4c7]">
                        {countedItems}/{assignedItems.length} barang
                      </span>
                    </div>
                  );
                })}
            </div>
          )}

          <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-3 dark:border-[#263449] lg:flex-row">
            <label className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={itemSearch}
                onChange={(event) => setItemSearch(event.target.value)}
                placeholder="Cari barang atau petugas"
                className={`${inputClass} pl-9`}
              />
            </label>
            <select
              value={countFilter}
              onChange={(event) => setCountFilter(event.target.value)}
              aria-label="Filter status penghitungan"
              className={`${inputClass} lg:w-52`}
            >
              <option value="all">Semua hasil hitung</option>
              <option value="counted">Sudah dihitung</option>
              <option value="pending">Belum dihitung</option>
            </select>
            <select
              value={varianceFilter}
              onChange={(event) => setVarianceFilter(event.target.value)}
              aria-label="Filter selisih stok"
              className={`${inputClass} lg:w-48`}
            >
              <option value="all">Semua selisih</option>
              <option value="variance">Ada selisih</option>
              <option value="no_variance">Tanpa selisih</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-287.5 text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-[#1b2a3d] dark:text-[#a7b4c7]">
                <tr>
                  <th className="px-4 py-3">Barang / status</th>
                  <th className="px-4 py-3">Petugas</th>
                  <th className="px-4 py-3">Stok sistem</th>
                  <th className="px-4 py-3">Stok fisik</th>
                  <th className="px-4 py-3">Selisih</th>
                  <th className="px-4 py-3">Alasan / catatan</th>
                  <th className="px-4 py-3">Dihitung / aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#263449]">
                {filteredItems.map((item) => {
                  const draft = countDrafts[item.id] || {
                    physicalStock:
                      item.physicalStock === null
                        ? ""
                        : String(item.physicalStock),
                    varianceReason: item.varianceReason || "",
                    notes: item.notes || "",
                  };
                  const systemStock =
                    item.systemStockAtCount ?? item.systemStock;
                  const draftDifference =
                    draft.physicalStock.trim() === ""
                      ? null
                      : Number(draft.physicalStock) - systemStock;
                  const canCount =
                    !canManage &&
                    ["in_progress", "revision_required"].includes(
                      selectedSession.status,
                    );
                  const countComplete = isCompleteCount(item);
                  const displayDifference =
                    canCount && draft.physicalStock.trim() !== ""
                      ? draftDifference
                      : countComplete
                        ? item.difference
                        : null;
                  return (
                    <tr
                      key={item.id}
                      className="align-top hover:bg-teal-50/40 dark:hover:bg-teal-950/10"
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.item?.name || "Barang tidak tersedia"}
                        </p>
                        <span
                          className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                            countComplete
                              ? "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          {countComplete
                            ? "Sudah dihitung"
                            : "Belum dihitung"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {canManage &&
                        ["draft", "in_progress", "revision_required"].includes(
                          selectedSession.status,
                        ) ? (
                          <select
                            value={item.assignedUserId || ""}
                            onChange={(event) =>
                              updateAssignment(item.itemId, event.target.value)
                            }
                            aria-label={`Petugas ${item.item?.name || ""}`}
                            className={`${inputClass} min-w-44`}
                          >
                            <option value="">Pilih staff</option>
                            {staff.map((person) => (
                              <option key={person.id} value={person.id}>
                                {person.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-slate-700 dark:text-slate-200">
                            {item.assignedStaff?.name || "Belum ditetapkan"}
                          </span>
                        )}
                        {canManage && item.assignmentActor?.name && (
                          <p className="mt-1 text-xs text-slate-500 dark:text-[#a7b4c7]">
                            Ditugaskan oleh {item.assignmentActor.name}
                            {item.assignedAt
                              ? ` · ${new Date(item.assignedAt).toLocaleString()}`
                              : ""}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-200">
                        {systemStock}
                      </td>
                      <td className="px-4 py-3">
                        {canCount ? (
                          <form
                            id={`count-${item.id}`}
                            onSubmit={(event) => void saveCount(event, item)}
                            className="flex min-w-32 flex-col gap-2"
                          >
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={draft.physicalStock}
                              onChange={(event) =>
                                updateCountDraft(
                                  item.id,
                                  "physicalStock",
                                  event.target.value,
                                )
                              }
                              aria-label={`Stok fisik ${item.item?.name || ""}`}
                              className={inputClass}
                            />
                            <input
                              value={draft.varianceReason}
                              onChange={(event) =>
                                updateCountDraft(
                                  item.id,
                                  "varianceReason",
                                  event.target.value,
                                )
                              }
                              maxLength={150}
                              placeholder="Alasan selisih"
                              aria-label={`Alasan selisih ${item.item?.name || ""}`}
                              className={inputClass}
                            />
                            <input
                              value={draft.notes}
                              onChange={(event) =>
                                updateCountDraft(item.id, "notes", event.target.value)
                              }
                              maxLength={1000}
                              placeholder="Catatan"
                              aria-label={`Catatan ${item.item?.name || ""}`}
                              className={inputClass}
                            />
                          </form>
                        ) : (
                          <span className="text-slate-700 dark:text-slate-200">
                            {countComplete
                              ? item.physicalStock
                              : "—"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-200">
                        {displayDifference === null
                          ? "—"
                          : displayDifference > 0
                            ? `+${displayDifference}`
                            : displayDifference}
                      </td>
                      <td className="max-w-56 px-4 py-3 text-slate-600 dark:text-[#a7b4c7]">
                        <p>
                          {countComplete
                            ? item.varianceReason || "—"
                            : "—"}
                        </p>
                        {countComplete && item.notes && (
                          <p className="mt-1 text-xs">{item.notes}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {canCount ? (
                          <button
                            type="submit"
                            form={`count-${item.id}`}
                            disabled={busy}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                          >
                            <Save className="h-4 w-4" />
                            Simpan
                          </button>
                        ) : (
                          <>
                            <p className="text-slate-700 dark:text-slate-200">
                              {item.counter?.name || "Belum dihitung"}
                            </p>
                            {item.countedAt && (
                              <p className="mt-1 text-xs text-slate-500 dark:text-[#a7b4c7]">
                                {new Date(item.countedAt).toLocaleString()}
                              </p>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredItems.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-10 text-center text-sm text-slate-500 dark:text-[#a7b4c7]"
                    >
                      Tidak ada barang yang sesuai dengan pencarian atau filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {canManage && (
        <>
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-[#263449] dark:bg-[#111c2e]">
            <div className="border-b border-slate-200 px-5 py-4 dark:border-[#263449]">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-300">
                  <History className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-semibold text-slate-900 dark:text-slate-100">
                    Riwayat Hasil Stock Opname
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500 dark:text-[#a7b4c7]">
                    Arsip hasil yang sudah difinalisasi. Nilai stok diambil dari
                    snapshot transaksi finalisasi.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-3 border-b border-slate-100 px-5 py-4 dark:border-[#263449] md:grid-cols-2 xl:grid-cols-5">
              <label className="relative md:col-span-2 xl:col-span-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={historySearch}
                  onChange={(event) => {
                    setHistorySearch(event.target.value);
                    setHistoryPage(0);
                  }}
                  placeholder="Cari barang atau sesi"
                  aria-label="Cari barang atau nomor sesi"
                  className={`${inputClass} pl-9`}
                />
              </label>
              <label className="text-xs font-medium text-slate-500 dark:text-[#a7b4c7]">
                Dari tanggal sesi
                <input
                  type="date"
                  value={historyFromDate}
                  onChange={(event) => {
                    setHistoryFromDate(event.target.value);
                    setHistoryPage(0);
                  }}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className="text-xs font-medium text-slate-500 dark:text-[#a7b4c7]">
                Sampai tanggal sesi
                <input
                  type="date"
                  value={historyToDate}
                  onChange={(event) => {
                    setHistoryToDate(event.target.value);
                    setHistoryPage(0);
                  }}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <select
                value={historyStaffId}
                onChange={(event) => {
                  setHistoryStaffId(event.target.value);
                  setHistoryPage(0);
                }}
                aria-label="Filter petugas"
                className={inputClass}
              >
                <option value="">Semua petugas</option>
                {historyStaff.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                  </option>
                ))}
              </select>
              <select
                value={historyVariance}
                onChange={(event) => {
                  setHistoryVariance(event.target.value);
                  setHistoryPage(0);
                }}
                aria-label="Filter status selisih"
                className={inputClass}
              >
                <option value="all">Semua hasil</option>
                <option value="variance">Ada selisih</option>
                <option value="no_variance">Tanpa selisih</option>
              </select>
            </div>

            {historyError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 border-b border-red-100 bg-red-50 px-5 py-3 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/20 dark:text-red-300"
              >
                <span>{historyError}</span>
                <button
                  type="button"
                  onClick={() => void loadFinalizedHistory(historyPage)}
                  className="font-semibold underline"
                >
                  Coba lagi
                </button>
              </div>
            )}

            {historyLoading && (
              <p className="px-5 py-4 text-sm text-slate-500 dark:text-[#a7b4c7]">
                <LoaderCircle className="mr-2 inline h-4 w-4 animate-spin" />
                Memuat riwayat hasil...
              </p>
            )}
            {!historyLoading && !historyError && history.length === 0 && (
              <div className="px-5 py-10 text-center">
                <History className="mx-auto h-8 w-8 text-slate-400" />
                <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                  Belum ada hasil final yang sesuai.
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-[#a7b4c7]">
                  Sesi akan muncul di sini setelah admin menyelesaikan
                  finalisasi.
                </p>
              </div>
            )}
            {history.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-280 text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-[#1b2a3d] dark:text-[#a7b4c7]">
                    <tr>
                      <th className="px-4 py-3">Barang</th>
                      <th className="px-4 py-3">Sesi</th>
                      <th className="px-4 py-3">Dihitung</th>
                      <th className="px-4 py-3">Sistem</th>
                      <th className="px-4 py-3">Fisik</th>
                      <th className="px-4 py-3">Selisih</th>
                      <th className="px-4 py-3">Petugas</th>
                      <th className="px-4 py-3">Finalisasi</th>
                      <th className="px-4 py-3">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#263449]">
                    {history.map((record) => {
                      const snapshot = record.newData || {};
                      const systemStock =
                        snapshot.systemStockAtCount ??
                        record.sessionItem.systemStockAtCount;
                      const physicalStock =
                        snapshot.physicalStock ?? record.sessionItem.physicalStock;
                      const difference = record.sessionItem.difference;
                      const itemName =
                        typeof snapshot.itemName === "string"
                          ? snapshot.itemName
                          : record.item?.name || "Barang tidak tersedia";
                      const isExpanded = historyDetailId === record.id;
                      const finalizedAt =
                        record.StockOpnameSession.finalizedAt;
                      const variance =
                        typeof difference === "number" && difference !== 0;
                      const detailFields: [string, unknown][] = [
                        ["Nomor sesi", record.StockOpnameSession.sessionNumber],
                        ["Nama sesi", record.StockOpnameSession.title],
                        ["Tanggal sesi", formatDate(record.StockOpnameSession.opnameDate)],
                        ["Stok sistem saat hitung", systemStock],
                        ["Stok fisik", physicalStock],
                        ["Selisih", difference],
                        ["Pergerakan selama sesi", snapshot.movementDelta],
                        ["Penyesuaian final", snapshot.quantityDelta],
                        ["Stok akhir saat finalisasi", snapshot.stock],
                        ["Petugas", record.sessionItem.counter?.name],
                        [
                          "Waktu penghitungan",
                          record.sessionItem.countedAt
                            ? new Date(record.sessionItem.countedAt).toLocaleString()
                            : null,
                        ],
                        [
                          "Admin finalisasi",
                          record.StockOpnameSession.finalizer?.name ||
                            record.actor?.name,
                        ],
                        [
                          "Waktu finalisasi",
                          finalizedAt ? new Date(finalizedAt).toLocaleString() : null,
                        ],
                        ["Alasan selisih", record.sessionItem.varianceReason],
                        ["Catatan petugas", record.sessionItem.notes],
                      ];
                      return (
                        <Fragment key={record.id}>
                          <tr
                            className="transition-colors hover:bg-teal-50/50 dark:hover:bg-teal-950/10"
                          >
                            <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100">
                              {itemName}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-slate-700 dark:text-slate-200">
                                {record.StockOpnameSession.title}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-[#a7b4c7]">
                                {record.StockOpnameSession.sessionNumber}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-[#a7b4c7]">
                              {record.sessionItem.countedAt
                                ? new Date(
                                    record.sessionItem.countedAt,
                                  ).toLocaleString()
                                : "—"}
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-[#a7b4c7]">
                              {formatAuditValue(systemStock)}
                            </td>
                            <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100">
                              {formatAuditValue(physicalStock)}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`rounded-full px-2 py-1 text-xs font-semibold ${
                                  variance
                                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                                    : "bg-green-100 text-green-800 dark:bg-green-950/40 dark:text-green-300"
                                }`}
                              >
                                {variance
                                  ? `${Number(difference) > 0 ? "+" : ""}${formatAuditValue(difference)}`
                                  : "Sesuai"}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-[#a7b4c7]">
                              {record.sessionItem.counter?.name || "—"}
                            </td>
                            <td className="px-4 py-3">
                              <p className="text-slate-700 dark:text-slate-200">
                                {record.StockOpnameSession.finalizer?.name ||
                                  record.actor?.name ||
                                  "—"}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-[#a7b4c7]">
                                {finalizedAt
                                  ? new Date(finalizedAt).toLocaleString()
                                  : "—"}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() =>
                                  setHistoryDetailId(
                                    isExpanded ? "" : record.id,
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 dark:border-[#263449] dark:text-teal-300 dark:hover:bg-teal-950/30"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Detail
                              </button>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr key={`${record.id}-detail`}>
                              <td
                                colSpan={9}
                                className="bg-slate-50/70 px-4 py-4 dark:bg-[#101a2a]"
                              >
                                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                                  {detailFields.map(([label, value]) => (
                                    <div
                                      key={label}
                                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-[#263449] dark:bg-[#141f31]"
                                    >
                                      <p className="text-xs font-medium text-slate-500 dark:text-[#a7b4c7]">
                                        {label}
                                      </p>
                                      <p className="mt-1 wrap-break-words text-sm text-slate-800 dark:text-slate-100">
                                        {formatAuditValue(value)}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {historyTotal > HISTORY_PAGE_SIZE && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 dark:border-[#263449]">
                <p className="text-sm text-slate-500 dark:text-[#a7b4c7]">
                  Menampilkan {historyPage * HISTORY_PAGE_SIZE + 1}–
                  {Math.min(
                    (historyPage + 1) * HISTORY_PAGE_SIZE,
                    historyTotal,
                  )}{" "}
                  dari {historyTotal} hasil
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={historyPage === 0 || historyLoading}
                    onClick={() => setHistoryPage((page) => page - 1)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#263449] dark:text-slate-200 dark:hover:bg-[#1b2a3d]"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={
                      (historyPage + 1) * HISTORY_PAGE_SIZE >= historyTotal ||
                      historyLoading
                    }
                    onClick={() => setHistoryPage((page) => page + 1)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#263449] dark:text-slate-200 dark:hover:bg-[#1b2a3d]"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-[#263449] dark:bg-[#111c2e]">
            <button
              type="button"
              aria-expanded={legacyOpen}
              onClick={() => {
                const nextOpen = !legacyOpen;
                setLegacyOpen(nextOpen);
                if (nextOpen && !legacyLoaded) void loadLegacyHistory();
              }}
              className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-[#1b2a3d]"
            >
              <span>
                <span className="block font-semibold text-slate-900 dark:text-slate-100">
                  Riwayat Stock Opname Legacy
                </span>
                <span className="mt-0.5 block text-sm text-slate-500 dark:text-[#a7b4c7]">
                  Arsip pencatatan lama, ditampilkan terpisah dari sesi baru.
                </span>
              </span>
              <ChevronDown
                className={`h-5 w-5 shrink-0 transition-transform ${
                  legacyOpen ? "rotate-180" : ""
                }`}
              />
            </button>
            {legacyOpen && (
              <>
                {legacyError ? (
                  <div
                    role="alert"
                    className="flex items-center justify-between gap-3 border-t border-red-100 px-5 py-4 text-sm text-red-700 dark:border-red-900/40 dark:text-red-300"
                  >
                    {legacyError}
                    <button
                      type="button"
                      onClick={() => void loadLegacyHistory()}
                      className="font-semibold underline"
                    >
                      Coba lagi
                    </button>
                  </div>
                ) : !legacyLoaded ? (
                  <p className="border-t border-slate-100 px-5 py-4 text-sm text-slate-500 dark:border-[#263449] dark:text-[#a7b4c7]">
                    Memuat riwayat lama...
                  </p>
                ) : legacyHistory.length === 0 ? (
                  <p className="border-t border-slate-100 px-5 py-6 text-sm text-slate-500 dark:border-[#263449] dark:text-[#a7b4c7]">
                    Belum ada riwayat legacy.
                  </p>
                ) : (
                  <div className="overflow-x-auto border-t border-slate-100 dark:border-[#263449]">
                    <table className="w-full min-w-155 text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-[#1b2a3d] dark:text-[#a7b4c7]">
                        <tr>
                          <th className="px-5 py-3">Barang</th>
                          <th className="px-5 py-3">Tanggal</th>
                          <th className="px-5 py-3">Sistem</th>
                          <th className="px-5 py-3">Fisik</th>
                          <th className="px-5 py-3">Selisih</th>
                          <th className="px-5 py-3">Dicatat oleh</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-[#263449]">
                        {legacyHistory.map((record) => (
                          <tr key={record.id}>
                            <td className="px-5 py-3 font-medium text-slate-800 dark:text-slate-100">
                              {record.Item?.name || "—"}
                            </td>
                            <td className="px-5 py-3 text-slate-600 dark:text-[#a7b4c7]">
                              {formatDate(record.opnameDate)}
                            </td>
                            <td className="px-5 py-3 text-slate-600 dark:text-[#a7b4c7]">
                              {record.systemStock}
                            </td>
                            <td className="px-5 py-3 text-slate-600 dark:text-[#a7b4c7]">
                              {record.physicalStock}
                            </td>
                            <td className="px-5 py-3 text-slate-600 dark:text-[#a7b4c7]">
                              {record.difference > 0
                                ? `+${record.difference}`
                                : record.difference}
                            </td>
                            <td className="px-5 py-3 text-slate-600 dark:text-[#a7b4c7]">
                              {record.User?.name || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </section>
        </>
      )}

      {submitDialog && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="stock-opname-submit-title"
            aria-describedby="stock-opname-submit-message"
            className="w-full max-w-md animate-[fadeSlideIn_180ms_ease-out] rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xl dark:border-[#263449] dark:bg-[#111c2e]"
          >
            <div
              className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
                submitDialog.type === "success"
                  ? "bg-teal-100 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300"
                  : "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
              }`}
            >
              {submitDialog.type === "success" ? (
                <CheckCircle2 className="h-7 w-7" />
              ) : (
                <AlertCircle className="h-7 w-7" />
              )}
            </div>
            <h2
              id="stock-opname-submit-title"
              className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              {submitDialog.type === "success"
                ? "Berhasil Dikirim!"
                : "Pengiriman Gagal"}
            </h2>
            <p
              id="stock-opname-submit-message"
              className="mt-2 text-sm leading-6 text-slate-600 dark:text-[#a7b4c7]"
            >
              {submitDialog.message}
            </p>
            {submitDialog.type === "error" &&
              submitDialog.pendingCount !== undefined &&
              submitDialog.pendingCount > 0 && (
                <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                  {submitDialog.pendingCount} barang belum selesai dihitung.
                </p>
              )}
            <button
              type="button"
              onClick={() => {
                const submitted = submitDialog.type === "success";
                setSubmitDialog(null);
                if (submitted) setSelectedSession(null);
              }}
              className={`mt-6 inline-flex min-w-32 justify-center rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors ${
                submitDialog.type === "success"
                  ? "bg-teal-700 hover:bg-teal-800"
                  : "bg-amber-700 hover:bg-amber-800"
              }`}
            >
              {submitDialog.type === "success" ? "Mengerti" : "Kembali ke sesi"}
            </button>
          </div>
        </div>
      )}

      {createOpen && canManage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) {
              setCreateOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-session-title"
            className="my-auto max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl dark:bg-[#111c2e]"
          >
            <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-[#263449]">
              <div>
                <h2
                  id="create-session-title"
                  className="font-semibold text-slate-900 dark:text-slate-100"
                >
                  Buat sesi Stock Opname
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-[#a7b4c7]">
                  Stok barang tidak berubah sampai admin memfinalisasi sesi.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setCreateOpen(false)}
                aria-label="Tutup"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-[#1b2a3d]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(event) => void handleCreate(event)} className="space-y-4 px-5 py-5">
              <label className="block text-sm font-medium text-slate-700 dark:text-[#a7b4c7]">
                Nama sesi
                <input
                  value={createTitle}
                  onChange={(event) => setCreateTitle(event.target.value)}
                  maxLength={150}
                  required
                  className={`${inputClass} mt-1`}
                  placeholder="Contoh: Stock opname akhir semester"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-slate-700 dark:text-[#a7b4c7]">
                  Tanggal
                  <input
                    type="date"
                    value={createDate}
                    onChange={(event) => setCreateDate(event.target.value)}
                    required
                    className={`${inputClass} mt-1`}
                  />
                </label>
                <label className="block text-sm font-medium text-slate-700 dark:text-[#a7b4c7]">
                  Cakupan barang
                  <select
                    value={createScope}
                    onChange={(event) => {
                      setCreateScope(event.target.value as "all" | "selected");
                      setSelectedItemIds([]);
                    }}
                    className={`${inputClass} mt-1`}
                  >
                    <option value="all">Semua barang aktif</option>
                    <option value="selected">Pilih barang tertentu</option>
                  </select>
                </label>
              </div>

              {createScope === "selected" && (
                <fieldset className="rounded-lg border border-slate-200 p-3 dark:border-[#263449]">
                  <legend className="px-1 text-sm font-medium text-slate-700 dark:text-[#a7b4c7]">
                    Pilih barang aktif
                  </legend>
                  <div className="max-h-52 space-y-2 overflow-y-auto">
                    {activeItems.map((item) => (
                      <label
                        key={item.id}
                        className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-[#1b2a3d]"
                      >
                        <input
                          type="checkbox"
                          checked={selectedItemIds.includes(item.id)}
                          onChange={(event) =>
                            setSelectedItemIds((current) =>
                              event.target.checked
                                ? [...current, item.id]
                                : current.filter((id) => id !== item.id),
                            )
                          }
                          className="accent-teal-700"
                        />
                        <span className="flex-1">{item.name}</span>
                        <span className="text-xs text-slate-500 dark:text-[#a7b4c7]">
                          Stok {item.stock}
                        </span>
                      </label>
                    ))}
                    {activeItems.length === 0 && (
                      <p className="px-2 py-3 text-sm text-slate-500 dark:text-[#a7b4c7]">
                        Tidak ada barang aktif.
                      </p>
                    )}
                  </div>
                </fieldset>
              )}

              <p className="rounded-lg bg-teal-50 px-3 py-2 text-sm font-medium text-teal-900 dark:bg-teal-950/30 dark:text-teal-200">
                Jumlah barang yang akan diperiksa:{" "}
                {createScope === "all"
                  ? activeItems.length
                  : selectedItemIds.length}
              </p>

              <label className="block text-sm font-medium text-slate-700 dark:text-[#a7b4c7]">
                Catatan
                <textarea
                  value={createNotes}
                  onChange={(event) => setCreateNotes(event.target.value)}
                  maxLength={1000}
                  rows={3}
                  className={`${inputClass} mt-1`}
                  placeholder="Opsional"
                />
              </label>

              {createError && (
                <p
                  role="alert"
                  className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300"
                >
                  {createError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50 dark:bg-[#1b2a3d] dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {busy ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  Buat sesi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Opname;
