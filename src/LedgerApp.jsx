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
  const [ceMemo, setCeMemo]
