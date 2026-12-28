import React, { useState, useEffect, useMemo } from "react";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "./firebase";

// ---- 인라인 SVG 아이콘 (별도 패키지 오류 방지) ----
const Icon = ({ path, className = "w-5 h-5" }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {path}
  </svg>
);

const WalletIcon = ({ className }) => (
  <Icon
    className={className}
    path={
      <>
        <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
        <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
        <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
      </>
    }
  />
);

const HeartIcon = ({ className }) => (
  <Icon
    className={className}
    path={
      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    }
  />
);

const PieIcon = ({ className }) => (
  <Icon
    className={className}
    path={
      <>
        <path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
        <path d="M22 12A10 10 0 0 0 12 2v10Z" />
      </>
    }
  />
);

const ShieldIcon = ({ className }) => (
  <Icon
    className={className}
    path={<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />}
  />
);

const ChevronLeft = ({ className }) => (
  <Icon className={className} path={<path d="m15 18-6-6 6-6" />} />
);

const ChevronRight = ({ className }) => (
  <Icon className={className} path={<path d="m9 18 6-6-6-6" />} />
);

const PlusIcon = ({ className }) => (
  <Icon
    className={className}
    path={
      <>
        <path d="M5 12h14" />
        <path d="M12 5v14" />
      </>
    }
  />
);

const TrashIcon = ({ className }) => (
  <Icon
    className={className}
    path={
      <>
        <path d="M3 6h18" />
        <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
      </>
    }
  />
);

const DownloadIcon = ({ className }) => (
  <Icon
    className={className}
    path={
      <>
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" x2="12" y1="15" y2="3" />
      </>
    }
  />
);

const CloudIcon = ({ className }) => (
  <Icon
    className={className}
    path={<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />}
  />
);

// ---- 상수 정의 ----
const EXPENSE_CATEGORIES = [
  "식비",
  "교통/차량",
  "주거/통신",
  "생활용품",
  "쇼핑/의류",
  "건강/의료",
  "문화/여가",
  "교육/육아",
  "경조사",
  "기타",
];

const INCOME_CATEGORIES = ["급여", "상여/보너스", "금융/투자", "부수입", "용돈/기타"];

const PAYMENT_METHODS = ["카드", "계좌이체", "현금", "간편결제"];

const CEREMONY_TYPES = ["결혼식", "장례식", "돌잔치", "생신/칠순", "승진/개업", "기타"];

const CHART_COLORS = [
  "#3b82f6",
  "#ef4444",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
  "#64748b",
  "#84cc16",
  "#f97316",
];

const getTodayStr = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const getCurrentMonthStr = () => getTodayStr().slice(0, 7);

const formatKRW = (n) => `${Number(n || 0).toLocaleString("ko-KR")}원`;
const formatNumberInput = (val) => {
  const digits = String(val || "").replace(/[^0-9]/g, "");
  return digits ? Number(digits).toLocaleString("ko-KR") : "";
};

export default function LedgerApp() {
  const [activeTab, setActiveTab] = useState("ledger"); // ledger | ceremony | summary
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthStr());

  // Firestore 실시간 데이터
  const [transactions, setTransactions] = useState([]);
  const [ceremonies, setCeremonies] = useState([]);
  const [syncStatus, setSyncStatus] = useState("connecting"); // connecting | synced | error
  const [syncError, setSyncError] = useState("");

  // 가계부 입력 폼 상태
  const [txType, setTxType] = useState("expense");
  const [txDate, setTxDate] = useState(getTodayStr());
  const [txAmount, setTxAmount] = useState("");
  const [txCategory, setTxCategory] = useState("식비");
  const [txMethod, setTxMethod] = useState("카드");
  const [txMemo, setTxMemo] = useState("");
  const [txFilter, setTxFilter] = useState("all"); // all | expense | income
  const [isSavingTx, setIsSavingTx] = useState(false);

  // 경조사 입력 폼 상태
  const [ceDate, setCeDate] = useState(getTodayStr());
  const [ceDirection, setCeDirection] = useState("sent"); // sent(보냄) | received(받음)
  const [ceType, setCeType] = useState("결혼식");
  const [ceName, setCeName] = useState("");
  const [ceRelation, setCeRelation] = useState("");
  const [ceAmount, setCeAmount] = useState("");
  const [ceMemo, setCeMemo] = useState("");
  const [ceSearch, setCeSearch] = useState("");
  const [ceFilterDir, setCeFilterDir] = useState("all");
  const [isSavingCe, setIsSavingCe] = useState(false);

  // 경조사 정정 메모 상태
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [noteInput, setNoteInput] = useState("");

  // Firestore 실시간 구독
  useEffect(() => {
    setSyncStatus("connecting");

    const txQuery = query(collection(db, "transactions"), orderBy("date", "desc"));
    const ceQuery = query(collection(db, "ceremonies"), orderBy("date", "desc"));

    const unsubTx = onSnapshot(
      txQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setTransactions(list);
        setSyncStatus("synced");
        setSyncError("");
        try {
          localStorage.setItem("my_ledger_tx_cache", JSON.stringify(list));
        } catch {}
      },
      (err) => {
        console.error("Transactions sync error:", err);
        setSyncStatus("error");
        setSyncError(err.message || "Firestore 연결 오류");
        try {
          const cached = JSON.parse(localStorage.getItem("my_ledger_tx_cache") || "[]");
          if (cached.length) setTransactions(cached);
        } catch {}
      }
    );

    const unsubCe = onSnapshot(
      ceQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        setCeremonies(list);
        try {
          localStorage.setItem("my_ledger_ce_cache", JSON.stringify(list));
        } catch {}
      },
      (err) => {
        console.error("Ceremonies sync error:", err);
        try {
          const cached = JSON.parse(localStorage.getItem("my_ledger_ce_cache") || "[]");
          if (cached.length) setCeremonies(cached);
        } catch {}
      }
    );

    return () => {
      unsubTx();
      unsubCe();
    };
  }, []);

  // 수입/지출 탭 변경 시 기본 카테고리 자동 변경
  useEffect(() => {
    if (txType === "expense" && !EXPENSE_CATEGORIES.includes(txCategory)) {
      setTxCategory(EXPENSE_CATEGORIES[0]);
    } else if (txType === "income" && !INCOME_CATEGORIES.includes(txCategory)) {
      setTxCategory(INCOME_CATEGORIES[0]);
    }
  }, [txType, txCategory]);

  // 월 이동
  const shiftMonth = (delta) => {
    const [y, m] = selectedMonth.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setSelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  const monthLabel = useMemo(() => {
    const [y, m] = selectedMonth.split("-");
    return `${y}년 ${Number(m)}월`;
  }, [selectedMonth]);

  // 선택 월 내역 & 경조사 내역
  const monthlyTxs = useMemo(
    () => transactions.filter((t) => (t.date || "").startsWith(selectedMonth)),
    [transactions, selectedMonth]
  );

  const monthlyCeremonies = useMemo(
    () => ceremonies.filter((c) => (c.date || "").startsWith(selectedMonth)),
    [ceremonies, selectedMonth]
  );

  const filteredMonthlyTxs = useMemo(() => {
    if (txFilter === "all") return monthlyTxs;
    return monthlyTxs.filter((t) => t.type === txFilter);
  }, [monthlyTxs, txFilter]);

  // 가계부 + 경조사 통합 집계
  const monthSummary = useMemo(() => {
    const txIncome = monthlyTxs
      .filter((t) => t.type === "income")
      .reduce((acc, t) => acc + Number(t.amount || 0), 0);
    const txExpense = monthlyTxs
      .filter((t) => t.type === "expense")
      .reduce((acc, t) => acc + Number(t.amount || 0), 0);

    const ceIncome = monthlyCeremonies
      .filter((c) => c.direction === "received")
      .reduce((acc, c) => acc + Number(c.amount || 0), 0);
    const ceExpense = monthlyCeremonies
      .filter((c) => c.direction === "sent")
      .reduce((acc, c) => acc + Number(c.amount || 0), 0);

    const income = txIncome + ceIncome;
    const expense = txExpense + ceExpense;
    const net = income - expense;
    const rate =
      income > 0
        ? Math.min(999, Math.round((expense / income) * 100))
        : expense > 0
        ? 100
        : 0;

    return {
      txIncome,
      txExpense,
      ceIncome,
      ceExpense,
      income,
      expense,
      net,
      rate,
      ceCount: monthlyCeremonies.length,
    };
  }, [monthlyTxs, monthlyCeremonies]);

  // 카테고리별 지출 비중 (가계부 기준)
  const categoryStats = useMemo(() => {
    const map = {};
    monthlyTxs
      .filter((t) => t.type === "expense")
      .forEach((t) => {
        const key = t.category || "기타";
        map[key] = (map[key] || 0) + Number(t.amount || 0);
      });
    const total = Object.values(map).reduce((a, b) => a + b, 0);
    return Object.entries(map)
      .map(([name, amount], idx) => ({
        name,
        amount,
        pct: total > 0 ? Math.round((amount / total) * 100) : 0,
        color: CHART_COLORS[idx % CHART_COLORS.length],
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [monthlyTxs]);

  // 결제 수단별 지출 (가계부 기준)
  const methodStats = useMemo(() => {
    const map = {};
    PAYMENT_METHODS.forEach((m) => (map[m] = 0));
    monthlyTxs
      .filter((t) => t.type === "expense")
      .forEach((t) => {
        const key = t.method || "기타";
        map[key] = (map[key] || 0) + Number(t.amount || 0);
      });
    return Object.entries(map).map(([name, amount]) => ({ name, amount }));
  }, [monthlyTxs]);

  // 최근 6개월 추이 (가계부 + 경조사 통합)
  const sixMonthTrend = useMemo(() => {
    const [y, m] = selectedMonth.split("-").map(Number);
    const arr = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(y, m - 1 - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const list = transactions.filter((t) => (t.date || "").startsWith(ym));
      const ceList = ceremonies.filter((c) => (c.date || "").startsWith(ym));
      const inc =
        list.filter((t) => t.type === "income").reduce((a, t) => a + Number(t.amount || 0), 0) +
        ceList
          .filter((c) => c.direction === "received")
          .reduce((a, c) => a + Number(c.amount || 0), 0);
      const exp =
        list.filter((t) => t.type === "expense").reduce((a, t) => a + Number(t.amount || 0), 0) +
        ceList
          .filter((c) => c.direction === "sent")
          .reduce((a, c) => a + Number(c.amount || 0), 0);
      arr.push({ ym, label: `${d.getMonth() + 1}월`, income: inc, expense: exp });
    }
    return arr;
  }, [transactions, ceremonies, selectedMonth]);

  // 경조사 필터 & 누적 집계
  const filteredCeremonies = useMemo(() => {
    return ceremonies.filter((c) => {
      if (ceFilterDir !== "all" && c.direction !== ceFilterDir) return false;
      if (ceSearch.trim()) {
        const q = ceSearch.trim().toLowerCase();
        const hay = `${c.name || ""} ${c.relation || ""} ${c.type || ""} ${c.memo || ""}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [ceremonies, ceFilterDir, ceSearch]);

  const ceremonyTotals = useMemo(() => {
    const sent = ceremonies
      .filter((c) => c.direction === "sent")
      .reduce((a, c) => a + Number(c.amount || 0), 0);
    const received = ceremonies
      .filter((c) => c.direction === "received")
      .reduce((a, c) => a + Number(c.amount || 0), 0);
    return { sent, received, diff: received - sent };
  }, [ceremonies]);

  // ---- Firestore 저장/수정/삭제 ----
  const handleAddTx = async (e) => {
    e.preventDefault();
    const amt = Number(String(txAmount).replace(/[^0-9]/g, ""));
    if (!amt || amt <= 0) {
      alert("금액을 1원 이상 입력해 주세요.");
      return;
    }
    setIsSavingTx(true);
    try {
      await addDoc(collection(db, "transactions"), {
        type: txType,
        date: txDate,
        amount: amt,
        category: txCategory,
        method: txType === "expense" ? txMethod : "계좌이체",
        memo: txMemo.trim() || txCategory,
        createdAt: serverTimestamp(),
      });
      setTxAmount("");
      setTxMemo("");
      setSelectedMonth(txDate.slice(0, 7));
    } catch (err) {
      alert(`저장 실패: ${err.message}`);
    } finally {
      setIsSavingTx(false);
    }
  };

  const handleDeleteTx = async (id) => {
    if (!window.confirm("이 가계부 내역을 삭제할까요?")) return;
    try {
      await deleteDoc(doc(db, "transactions", id));
    } catch (err) {
      alert(`삭제 실패: ${err.message}`);
    }
  };

  const handleAddCeremony = async (e) => {
    e.preventDefault();
    const amt = Number(String(ceAmount).replace(/[^0-9]/g, ""));
    if (!ceName.trim()) {
      alert("대상자 이름을 입력해 주세요.");
      return;
    }
    if (!amt || amt <= 0) {
      alert("금액을 1원 이상 입력해 주세요.");
      return;
    }
    setIsSavingCe(true);
    try {
      await addDoc(collection(db, "ceremonies"), {
        date: ceDate,
        direction: ceDirection,
        type: ceType,
        name: ceName.trim(),
        relation: ceRelation.trim(),
        amount: amt,
        memo: ceMemo.trim(),
        correctionNotes: [],
        createdAt: serverTimestamp(),
      });
      setCeName("");
      setCeRelation("");
      setCeAmount("");
      setCeMemo("");
    } catch (err) {
      alert(`경조사 저장 실패: ${err.message}`);
    } finally {
      setIsSavingCe(false);
    }
  };

  const handleAddCorrectionNote = async (ceremony) => {
    if (!noteInput.trim()) return;
    try {
      const existing = Array.isArray(ceremony.correctionNotes) ? ceremony.correctionNotes : [];
      const newNote = {
        text: noteInput.trim(),
        date: new Date().toISOString().slice(0, 10),
      };
      await updateDoc(doc(db, "ceremonies", ceremony.id), {
        correctionNotes: [...existing, newNote],
      });
      setEditingNoteId(null);
      setNoteInput("");
    } catch (err) {
      alert(`정정 메모 저장 실패: ${err.message}`);
    }
  };

  // CSV / JSON 백업 다운로드
  const downloadJSON = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      transactions,
      ceremonies,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `smart-ledger-backup-${getTodayStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadCeremonyCSV = () => {
    const headers = ["날짜", "구분", "행사종류", "이름", "관계", "금액", "메모", "정정메모"];
    const rows = ceremonies.map((c) => [
      c.date || "",
      c.direction === "sent" ? "보냄" : "받음",
      c.type || "",
      c.name || "",
      c.relation || "",
      c.amount || 0,
      (c.memo || "").replace(/,/g, " "),
      (c.correctionNotes || []).map((n) => `[${n.date}] ${n.text}`).join(" / ").replace(/,/g, " "),
    ]);
    const csv = "\uFEFF" + [headers, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ceremony-history-${getTodayStr()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // 도넛 차트 SVG 계산
  const donutSegments = useMemo(() => {
    const total = categoryStats.reduce((a, b) => a + b.amount, 0);
    if (total === 0) return [];
    let cumulative = 0;
    return categoryStats.map((cat) => {
      const pct = (cat.amount / total) * 100;
      const seg = { ...cat, dashArray: `${pct} ${100 - pct}`, dashOffset: -cumulative };
      cumulative += pct;
      return seg;
    });
  }, [categoryStats]);

  const maxTrendValue = useMemo(() => {
    let max = 100000;
    sixMonthTrend.forEach((m) => {
      if (m.income > max) max = m.income;
      if (m.expense > max) max = m.expense;
    });
    return max;
  }, [sixMonthTrend]);

  const navItems = [
    { id: "ledger", label: "가계부", icon: WalletIcon },
    { id: "ceremony", label: "경조사 보관함", shortLabel: "경조사", icon: HeartIcon },
    { id: "summary", label: "월별 결산", icon: PieIcon },
  ];

  const bannerBg =
    monthSummary.net > 0
      ? "bg-gradient-to-br from-emerald-900 to-teal-950"
      : monthSummary.net < 0
      ? "bg-gradient-to-br from-rose-900 to-slate-950"
      : "bg-slate-900";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* PC 좌측 사이드바 */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200 p-5">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
            <WalletIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold leading-tight">스마트 가계부</h1>
            <p className="text-xs text-slate-500">영구 경조사 관리</p>
          </div>
        </div>

        <nav className="space-y-1.5 flex-1">
          {navItems.map(({ id, label, icon: NavIcon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                  active
                    ? "bg-blue-50 text-blue-600"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <NavIcon className="w-5 h-5" />
                {label}
              </button>
            );
          })}
        </nav>

        {/* 실시간 동기화 상태 배지 */}
        <div className="mt-auto pt-4 border-t border-slate-100 space-y-2">
          <div
            className={`flex items-center gap-2 text-xs font-medium px-3 py-2 rounded-lg ${
              syncStatus === "synced"
                ? "bg-emerald-50 text-emerald-700"
                : syncStatus === "error"
                ? "bg-rose-50 text-rose-700"
                : "bg-amber-50 text-amber-700"
            }`}
          >
            <CloudIcon className="w-4 h-4 shrink-0" />
            <span>
              {syncStatus === "synced"
                ? "실시간 동기화 중"
                : syncStatus === "error"
                ? "동기화 오류"
                : "클라우드 연결 중..."}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 px-1">
            <ShieldIcon className="w-3.5 h-3.5 text-emerald-600" />
            <span>경조사 삭제 불가 보호 중</span>
          </div>
        </div>
      </aside>

      {/* 모바일 상단 헤더 */}
      <header className="md:hidden sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center">
            <WalletIcon className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-base font-bold leading-tight">스마트 가계부</h1>
            <p className="text-[11px] text-slate-500 leading-none">영구 경조사 관리</p>
          </div>
        </div>
        <div
          className={`flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full ${
            syncStatus === "synced"
              ? "bg-emerald-50 text-emerald-700"
              : syncStatus === "error"
              ? "bg-rose-50 text-rose-700"
              : "bg-amber-50 text-amber-700"
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              syncStatus === "synced"
                ? "bg-emerald-500"
                : syncStatus === "error"
                ? "bg-rose-500"
                : "bg-amber-500 animate-pulse"
            }`}
          />
          {syncStatus === "synced" ? "동기화" : syncStatus === "error" ? "오류" : "연결중"}
        </div>
      </header>

      {/* 메인 콘텐츠 영역 */}
      <main className="flex-1 md:ml-64 p-4 md:p-8 pb-24 md:pb-10 max-w-4xl w-full mx-auto space-y-5">
        {syncStatus === "error" && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-3 text-xs">
            <strong>Firebase 연결 확인 필요:</strong> {syncError} (Firestore 규칙 또는 네트워크 상태를 확인해 주세요.)
          </div>
        )}

        {/* ==================== 탭 1: 가계부 ==================== */}
        {activeTab === "ledger" && (
          <>
            {/* 상단 당월 통합 수지 배너 (가계부 + 경조사) */}
            <section className={`${bannerBg} text-white rounded-2xl p-5 shadow-md`}>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 bg-white/10 rounded-full px-2 py-1">
                  <button
                    onClick={() => shiftMonth(-1)}
                    className="p-1 hover:bg-white/15 rounded-full"
                    aria-label="이전 달"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-bold min-w-[82px] text-center">{monthLabel}</span>
                  <button
                    onClick={() => shiftMonth(1)}
                    className="p-1 hover:bg-white/15 rounded-full"
                    aria-label="다음 달"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-white/15">
                  {monthSummary.net > 0
                    ? "+ 흑자"
                    : monthSummary.net < 0
                    ? "- 적자"
                    : "— 수지균형"}
                </span>
              </div>

              <p className="text-xs text-white/75 mb-1">
                이달의 통합 수지 합산 (가계부 + 경조사)
              </p>
              <p className="text-3xl font-extrabold tracking-tight mb-4">
                {monthSummary.net > 0 ? "+" : ""}
                {formatKRW(monthSummary.net)}
              </p>

              {/* 수입/지출 통합 & 세부 카드 */}
              <div className="grid grid-cols-2 gap-2.5 mb-3">
                <div className="bg-white/10 rounded-xl p-3">
                  <p className="text-[11px] text-emerald-200 font-semibold mb-0.5">총 수입</p>
                  <p className="text-base sm:text-lg font-extrabold text-emerald-300">
                    +{formatKRW(monthSummary.income)}
                  </p>
                  <p className="text-[11px] text-white/75 mt-1 leading-snug">
                    가계부 {formatKRW(monthSummary.txIncome)}
                    <br />
                    경조사 {formatKRW(monthSummary.ceIncome)}
                  </p>
                </div>
                <div className="bg-white/10 rounded-xl p-3">
                  <p className="text-[11px] text-rose-200 font-semibold mb-0.5">
                    총 지출 ({monthSummary.rate}%)
                  </p>
                  <p className="text-base sm:text-lg font-extrabold text-rose-300">
                    -{formatKRW(monthSummary.expense)}
                  </p>
                  <p className="text-[11px] text-white/75 mt-1 leading-snug">
                    가계부 {formatKRW(monthSummary.txExpense)}
                    <br />
                    경조사 {formatKRW(monthSummary.ceExpense)}
                  </p>
                </div>
              </div>

              <div className="w-full h-2 bg-white/20 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    monthSummary.rate > 100 ? "bg-rose-400" : "bg-blue-400"
                  }`}
                  style={{ width: `${Math.min(100, monthSummary.rate)}%` }}
                />
              </div>
            </section>

            {/* 내역 간편 입력 */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold">내역 간편 입력</h2>
                <div className="inline-flex bg-slate-100 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setTxType("expense")}
                    className={`px-3.5 py-1 text-xs font-bold rounded-md transition ${
                      txType === "expense"
                        ? "bg-rose-500 text-white shadow-sm"
                        : "text-slate-600"
                    }`}
                  >
                    지출
                  </button>
                  <button
                    type="button"
                    onClick={() => setTxType("income")}
                    className={`px-3.5 py-1 text-xs font-bold rounded-md transition ${
                      txType === "income"
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "text-slate-600"
                    }`}
                  >
                    수입
                  </button>
                </div>
              </div>

              <form onSubmit={handleAddTx} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">날짜</label>
                    <input
                      type="date"
                      value={txDate}
                      onChange={(e) => setTxDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      금액 (원)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="0"
                      value={txAmount}
                      onChange={(e) => setTxAmount(formatNumberInput(e.target.value))}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm text-right font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      카테고리
                    </label>
                    <select
                      value={txCategory}
                      onChange={(e) => setTxCategory(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {(txType === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  {txType === "expense" && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1">
                        결제 방법
                      </label>
                      <div className="grid grid-cols-4 gap-1.5">
                        {PAYMENT_METHODS.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setTxMethod(m)}
                            className={`py-2.5 text-xs font-semibold rounded-xl border transition ${
                              txMethod === m
                                ? "bg-blue-600 text-white border-blue-600"
                                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">내용</label>
                  <input
                    type="text"
                    placeholder="예: 점심 식사, 커피, 월급 등"
                    value={txMemo}
                    onChange={(e) => setTxMemo(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSavingTx}
                  className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-bold text-sm flex items-center justify-center gap-1.5 transition shadow-sm"
                >
                  <PlusIcon className="w-4 h-4" />
                  {isSavingTx ? "저장 중..." : txType === "expense" ? "지출 추가" : "수입 추가"}
                </button>
              </form>
            </section>

            {/* 월별 내역 목록 */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold">
                  {monthLabel} 가계부 내역 ({filteredMonthlyTxs.length}건)
                </h2>
                <div className="inline-flex bg-slate-100 p-1 rounded-lg">
                  {[
                    { id: "all", label: "전체" },
                    { id: "expense", label: "지출" },
                    { id: "income", label: "수입" },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setTxFilter(f.id)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition ${
                        txFilter === f.id
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-500"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredMonthlyTxs.length === 0 ? (
                <div className="text-center py-10 text-sm text-slate-400">
                  등록된 내역이 없습니다. 위에서 첫 내역을 입력해 보세요!
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {filteredMonthlyTxs.map((t) => (
                    <li key={t.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                              t.type === "income"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {t.category}
                          </span>
                          {t.type === "expense" && (
                            <span className="text-[11px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                              {t.method}
                            </span>
                          )}
                          <span className="text-xs text-slate-400">{t.date}</span>
                        </div>
                        <p className="text-sm font-medium text-slate-800 truncate">{t.memo}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-sm font-bold ${
                            t.type === "income" ? "text-emerald-600" : "text-slate-900"
                          }`}
                        >
                          {t.type === "income" ? "+" : "-"}
                          {formatKRW(t.amount)}
                        </span>
                        <button
                          onClick={() => handleDeleteTx(t.id)}
                          className="p-1.5 text-slate-300 hover:text-rose-500 rounded-lg hover:bg-rose-50 transition"
                          aria-label="삭제"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {monthSummary.ceCount > 0 && (
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500">
                    이번 달 경조사 {monthSummary.ceCount}건 포함 (수입 +{formatKRW(monthSummary.ceIncome)} / 지출 -{formatKRW(monthSummary.ceExpense)})
                  </span>
                  <button
                    onClick={() => setActiveTab("ceremony")}
                    className="font-semibold text-indigo-600 hover:underline shrink-0 ml-2"
                  >
                    경조사 보기 →
                  </button>
                </div>
              )}
            </section>
          </>
        )}

        {/* ==================== 탭 2: 경조사 보관함 (삭제 불가) ==================== */}
        {activeTab === "ceremony" && (
          <>
            <section className="bg-gradient-to-br from-slate-900 to-indigo-950 text-white rounded-2xl p-5 shadow-md">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <ShieldIcon className="w-5 h-5 text-emerald-400" />
                  <span className="text-sm font-bold">영구 경조사 보관함</span>
                </div>
                <span className="text-[11px] bg-emerald-500/20 text-emerald-300 font-semibold px-2.5 py-1 rounded-full">
                  삭제 불가 보호 중
                </span>
              </div>
              <div className="grid grid-cols-3 gap-3 mt-4">
                <div className="bg-white/10 rounded-xl p-3">
                  <p className="text-[11px] text-white/70 mb-1">보낸 금액</p>
                  <p className="text-sm sm:text-base font-bold text-rose-300">
                    {formatKRW(ceremonyTotals.sent)}
                  </p>
                </div>
                <div className="bg-white/10 rounded-xl p-3">
                  <p className="text-[11px] text-white/70 mb-1">받은 금액</p>
                  <p className="text-sm sm:text-base font-bold text-emerald-300">
                    {formatKRW(ceremonyTotals.received)}
                  </p>
                </div>
                <div className="bg-white/10 rounded-xl p-3">
                  <p className="text-[11px] text-white/70 mb-1">누적 차액</p>
                  <p className="text-sm sm:text-base font-bold">
                    {ceremonyTotals.diff > 0 ? "+" : ""}
                    {formatKRW(ceremonyTotals.diff)}
                  </p>
                </div>
              </div>
            </section>

            {/* 경조사 등록 폼 */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold">경조사 기록 추가</h2>
                <div className="inline-flex bg-slate-100 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setCeDirection("sent")}
                    className={`px-3 py-1 text-xs font-bold rounded-md transition ${
                      ceDirection === "sent"
                        ? "bg-rose-500 text-white shadow-sm"
                        : "text-slate-600"
                    }`}
                  >
                    보냄
                  </button>
                  <button
                    type="button"
                    onClick={() => setCeDirection("received")}
                    className={`px-3 py-1 text-xs font-bold rounded-md transition ${
                      ceDirection === "received"
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "text-slate-600"
                    }`}
                  >
                    받음
                  </button>
                </div>
              </div>

              <form onSubmit={handleAddCeremony} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">날짜</label>
                    <input
                      type="date"
                      value={ceDate}
                      onChange={(e) => setCeDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      행사 종류
                    </label>
                    <select
                      value={ceType}
                      onChange={(e) => setCeType(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white"
                    >
                      {CEREMONY_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      대상자 이름
                    </label>
                    <input
                      type="text"
                      placeholder="예: 홍길동"
                      value={ceName}
                      onChange={(e) => setCeName(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">관계</label>
                    <input
                      type="text"
                      placeholder="예: 회사 동료, 대학 동기"
                      value={ceRelation}
                      onChange={(e) => setCeRelation(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      금액 (원)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="100,000"
                      value={ceAmount}
                      onChange={(e) => setCeAmount(formatNumberInput(e.target.value))}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm text-right font-semibold"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">메모</label>
                  <input
                    type="text"
                    placeholder="예: 본인 참석, 계좌이체 송금 등"
                    value={ceMemo}
                    onChange={(e) => setCeMemo(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                  />
                </div>

                <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  안내: 경조사 기록은 영구 보관을 위해 <strong>삭제가 불가능</strong>합니다. 오입력 시 저장 후 <strong>정정 메모</strong>를 남겨 관리하세요.
                </p>

                <button
                  type="submit"
                  disabled={isSavingCe}
                  className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-bold text-sm flex items-center justify-center gap-1.5 transition"
                >
                  <PlusIcon className="w-4 h-4" />
                  {isSavingCe ? "저장 중..." : "영구 경조사 기록 저장"}
                </button>
              </form>
            </section>

            {/* 백업 및 검색 */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="text-base font-bold">
                  영구 보관 내역 ({filteredCeremonies.length}건)
                </h2>
                <div className="flex gap-2">
                  <button
                    onClick={downloadCeremonyCSV}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                  >
                    <DownloadIcon className="w-3.5 h-3.5" /> CSV 백업
                  </button>
                  <button
                    onClick={downloadJSON}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
                  >
                    <DownloadIcon className="w-3.5 h-3.5" /> 전체 JSON
                  </button>
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="이름, 관계, 행사 종류 검색..."
                  value={ceSearch}
                  onChange={(e) => setCeSearch(e.target.value)}
                  className="flex-1 px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
                />
                <select
                  value={ceFilterDir}
                  onChange={(e) => setCeFilterDir(e.target.value)}
                  className="px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold bg-white"
                >
                  <option value="all">전체</option>
                  <option value="sent">보냄</option>
                  <option value="received">받음</option>
                </select>
              </div>

              {filteredCeremonies.length === 0 ? (
                <div className="text-center py-10 text-sm text-slate-400">
                  보관된 경조사 내역이 없습니다.
                </div>
              ) : (
                <ul className="space-y-3">
                  {filteredCeremonies.map((c) => (
                    <li
                      key={c.id}
                      className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                c.direction === "sent"
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {c.direction === "sent" ? "보냄" : "받음"}
                            </span>
                            <span className="text-[11px] font-semibold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full">
                              {c.type}
                            </span>
                            <span className="text-xs text-slate-400">{c.date}</span>
                          </div>
                          <p className="text-sm font-bold text-slate-900 mt-1.5">
                            {c.name}{" "}
                            {c.relation && (
                              <span className="text-xs font-normal text-slate-500">
                                ({c.relation})
                              </span>
                            )}
                          </p>
                          {c.memo && <p className="text-xs text-slate-600 mt-0.5">{c.memo}</p>}
                        </div>
                        <span className="text-base font-extrabold text-slate-900 shrink-0">
                          {formatKRW(c.amount)}
                        </span>
                      </div>

                      {/* 정정 메모 목록 */}
                      {Array.isArray(c.correctionNotes) && c.correctionNotes.length > 0 && (
                        <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 space-y-1">
                          {c.correctionNotes.map((n, idx) => (
                            <p key={idx} className="text-[11px] text-amber-900">
                              <span className="font-semibold">[정정 {n.date}]</span> {n.text}
                            </p>
                          ))}
                        </div>
                      )}

                      {/* 정정 메모 추가 UI */}
                      {editingNoteId === c.id ? (
                        <div className="flex gap-2 pt-1">
                          <input
                            type="text"
                            placeholder="정정 사유나 보완 내용을 입력"
                            value={noteInput}
                            onChange={(e) => setNoteInput(e.target.value)}
                            className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                          />
                          <button
                            onClick={() => handleAddCorrectionNote(c)}
                            className="px-3 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg"
                          >
                            저장
                          </button>
                          <button
                            onClick={() => {
                              setEditingNoteId(null);
                              setNoteInput("");
                            }}
                            className="px-2.5 py-1.5 text-slate-500 text-xs font-semibold"
                          >
                            취소
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] text-slate-400 flex items-center gap-1">
                            <ShieldIcon className="w-3 h-3 text-emerald-500" /> 영구 보관
                          </span>
                          <button
                            onClick={() => {
                              setEditingNoteId(c.id);
                              setNoteInput("");
                            }}
                            className="text-[11px] font-semibold text-indigo-600 hover:underline"
                          >
                            + 정정 메모 추가
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}

        {/* ==================== 탭 3: 월별 결산 ==================== */}
        {activeTab === "summary" && (
          <>
            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => shiftMonth(-1)}
                  className="p-2 hover:bg-slate-100 rounded-xl"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <h2 className="text-lg font-bold min-w-[100px] text-center">{monthLabel} 결산</h2>
                <button
                  onClick={() => shiftMonth(1)}
                  className="p-2 hover:bg-slate-100 rounded-xl"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <button
                onClick={downloadJSON}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50"
              >
                <DownloadIcon className="w-3.5 h-3.5" /> 전체 백업
              </button>
            </section>

            {/* 핵심 지표 카드 (가계부 + 경조사 통합) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                <p className="text-xs text-slate-500 mb-1">총 수입 (통합)</p>
                <p className="text-xl font-extrabold text-emerald-600">
                  {formatKRW(monthSummary.income)}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  가계부 {formatKRW(monthSummary.txIncome)} · 경조사 {formatKRW(monthSummary.ceIncome)}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                <p className="text-xs text-slate-500 mb-1">총 지출 (통합)</p>
                <p className="text-xl font-extrabold text-rose-600">
                  {formatKRW(monthSummary.expense)}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  가계부 {formatKRW(monthSummary.txExpense)} · 경조사 {formatKRW(monthSummary.ceExpense)}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                <p className="text-xs text-slate-500 mb-1">순수익 (지출률 {monthSummary.rate}%)</p>
                <p
                  className={`text-xl font-extrabold ${
                    monthSummary.net >= 0 ? "text-blue-600" : "text-rose-600"
                  }`}
                >
                  {monthSummary.net > 0 ? "+" : ""}
                  {formatKRW(monthSummary.net)}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  가계부 + 경조사 {monthSummary.ceCount}건 합산
                </p>
              </div>
            </div>

            {/* 카테고리별 지출 도넛 차트 */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-base font-bold mb-4">카테고리별 지출 비중 (가계부)</h3>
              {categoryStats.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-8">
                  이번 달 가계부 지출 내역이 없습니다.
                </p>
              ) : (
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="relative w-44 h-44 shrink-0">
                    <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                      {donutSegments.map((seg) => (
                        <circle
                          key={seg.name}
                          cx="18"
                          cy="18"
                          r="15.915"
                          fill="transparent"
                          stroke={seg.color}
                          strokeWidth="4.2"
                          strokeDasharray={seg.dashArray}
                          strokeDashoffset={seg.dashOffset}
                        />
                      ))}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-[11px] text-slate-400">가계부 지출</span>
                      <span className="text-xs font-extrabold text-slate-900">
                        {formatKRW(monthSummary.txExpense)}
                      </span>
                    </div>
                  </div>
                  <ul className="flex-1 w-full space-y-2">
                    {categoryStats.map((cat) => (
                      <li key={cat.name} className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className="font-medium text-slate-700">{cat.name}</span>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-slate-900">{formatKRW(cat.amount)}</span>
                          <span className="text-xs text-slate-400 ml-1.5">({cat.pct}%)</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* 결제 수단별 지출 */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-base font-bold mb-4">결제 수단별 지출 (가계부)</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {methodStats.map((m) => (
                  <div key={m.name} className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                    <p className="text-xs text-slate-500 mb-1">{m.name}</p>
                    <p className="text-sm font-bold text-slate-900">{formatKRW(m.amount)}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* 최근 6개월 추이 */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold">최근 6개월 수입/지출 추이 (통합)</h3>
                <div className="flex items-center gap-3 text-[11px] font-semibold">
                  <span className="flex items-center gap-1 text-emerald-600">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> 수입
                  </span>
                  <span className="flex items-center gap-1 text-rose-600">
                    <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> 지출
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-6 gap-2 items-end h-44 pt-4">
                {sixMonthTrend.map((m) => (
                  <div key={m.ym} className="flex flex-col items-center gap-1 h-full justify-end">
                    <div className="w-full flex items-end justify-center gap-1 flex-1">
                      <div
                        className="w-3 sm:w-4 bg-emerald-500 rounded-t-md transition-all"
                        style={{
                          height: `${Math.max(4, Math.round((m.income / maxTrendValue) * 100))}%`,
                        }}
                        title={`수입: ${formatKRW(m.income)}`}
                      />
                      <div
                        className="w-3 sm:w-4 bg-rose-500 rounded-t-md transition-all"
                        style={{
                          height: `${Math.max(4, Math.round((m.expense / maxTrendValue) * 100))}%`,
                        }}
                        title={`지출: ${formatKRW(m.expense)}`}
                      />
                    </div>
                    <span className="text-xs font-semibold text-slate-500">{m.label}</span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      {/* 모바일 하단 고정 탭 바 */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 grid grid-cols-3 z-20 pb-[env(safe-area-inset-bottom)]">
        {navItems.map(({ id, label, shortLabel, icon: NavIcon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`py-2.5 flex flex-col items-center gap-0.5 text-[11px] font-bold transition ${
                active ? "text-blue-600" : "text-slate-400"
              }`}
            >
              <NavIcon className="w-5 h-5" />
              <span>{shortLabel || label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
