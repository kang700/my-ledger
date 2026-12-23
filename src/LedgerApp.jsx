import React, { useState, useEffect, useMemo } from 'react';
import {
  Wallet,
  HeartHandshake,
  PieChart,
  Plus,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Lock,
  Download,
  Search,
  Edit3,
  Check,
  X,
  TrendingUp,
  TrendingDown,
  Minus,
  FileText,
  CreditCard,
  Banknote,
  ArrowRightLeft,
  Smartphone,
  ShieldCheck,
} from 'lucide-react';

const STORAGE_TX_KEY = 'my_ledger_transactions_v1';
const STORAGE_CEREMONY_KEY = 'my_ledger_ceremony_history_v1';

const EXPENSE_CATEGORIES = ['식비', '카페/간식', '교통/차량', '쇼핑', '주거/통신', '의료/건강', '문화/여가', '교육/육아', '생활용품', '경조사', '기타'];
const INCOME_CATEGORIES = ['급여', '상여/인센티브', '부수입', '투자수익', '용돈', '경조사', '기타'];
const PAYMENT_METHODS = [
  { id: '카드', label: '카드', icon: CreditCard },
  { id: '계좌이체', label: '계좌이체', icon: ArrowRightLeft },
  { id: '현금', label: '현금', icon: Banknote },
  { id: '간편결제', label: '간편결제', icon: Smartphone },
];

const DONUT_COLORS = [
  '#2563EB', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6',
  '#06B6D4', '#EC4899', '#84CC16', '#F97316', '#6366F1', '#64748B',
];

function getTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMonthKey(dateStr) {
  return (dateStr || getTodayStr()).slice(0, 7);
}

function shiftMonth(monthKey, delta) {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey) {
  const [y, m] = monthKey.split('-');
  return `${y}년 ${Number(m)}월`;
}

function formatKRW(num) {
  const n = Number(num) || 0;
  return n.toLocaleString('ko-KR');
}

function parseAmount(str) {
  return Number(String(str).replace(/[^0-9]/g, '')) || 0;
}

function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function SimpleDonutChart({ data, total }) {
  if (!total || data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-slate-400 text-sm">
        해당 월의 지출 데이터가 없습니다.
      </div>
    );
  }

  const size = 180;
  const strokeWidth = 28;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  let cumulativePercent = 0;

  return (
    <div className="relative flex items-center justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        {data.map((item, idx) => {
          const percent = item.amount / total;
          const dashLength = percent * circumference;
          const dashOffset = -cumulativePercent * circumference;
          cumulativePercent += percent;
          return (
            <circle
              key={item.category}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke={DONUT_COLORS[idx % DONUT_COLORS.length]}
              strokeWidth={strokeWidth}
              strokeDasharray={`${dashLength} ${circumference}`}
              strokeDashoffset={dashOffset}
            />
          );
        })}
      </svg>
      <div className="absolute flex flex-col items-center text-center">
        <span className="text-[11px] text-slate-500">총 지출</span>
        <span className="text-base font-bold text-slate-800">{formatKRW(total)}원</span>
      </div>
    </div>
  );
}

function SixMonthBarChart({ series }) {
  const maxVal = Math.max(
    1,
    ...series.map((s) => Math.max(s.income, s.expense))
  );

  return (
    <div className="flex items-end justify-between gap-2 h-44 pt-4 px-1">
      {series.map((item) => {
        const incH = Math.round((item.income / maxVal) * 100);
        const expH = Math.round((item.expense / maxVal) * 100);
        return (
          <div key={item.monthKey} className="flex-1 flex flex-col items-center gap-1.5 h-full">
            <div className="flex items-end justify-center gap-1 w-full flex-1">
              <div
                title={`수입: ${formatKRW(item.income)}원`}
                className="w-2.5 sm:w-3.5 bg-blue-500 rounded-t-sm transition-all duration-300"
                style={{ height: `${Math.max(item.income > 0 ? 4 : 0, incH)}%` }}
              />
              <div
                title={`지출: ${formatKRW(item.expense)}원`}
                className="w-2.5 sm:w-3.5 bg-rose-400 rounded-t-sm transition-all duration-300"
                style={{ height: `${Math.max(item.expense > 0 ? 4 : 0, expH)}%` }}
              />
            </div>
            <span className="text-[11px] font-medium text-slate-500">
              {Number(item.monthKey.slice(5))}월
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default function LedgerApp() {
  const [activeTab, setActiveTab] = useState('ledger');
  const [selectedMonth, setSelectedMonth] = useState(getMonthKey(getTodayStr()));
  const [includeCeremonyInStats, setIncludeCeremonyInStats] = useState(true);

  const [transactions, setTransactions] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_TX_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [ceremonies, setCeremonies] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_CEREMONY_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TX_KEY, JSON.stringify(transactions));
    } catch {
      // ignore storage quota errors
    }
  }, [transactions]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CEREMONY_KEY, JSON.stringify(ceremonies));
    } catch {
      // ignore storage quota errors
    }
  }, [ceremonies]);

  const [txType, setTxType] = useState('expense');
  const [txDate, setTxDate] = useState(getTodayStr());
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('식비');
  const [txPayment, setTxPayment] = useState('카드');
  const [txDesc, setTxDesc] = useState('');
  const [txFilter, setTxFilter] = useState('all');

  const [cDate, setCDate] = useState(getTodayStr());
  const [cDirection, setCDirection] = useState('send');
  const [cEventType, setCEventType] = useState('결혼식');
  const [cAmount, setCAmount] = useState('');
  const [cAffiliation, setCAffiliation] = useState('');
  const [cName, setCName] = useState('');
  const [cAttended, setCAttended] = useState(true);
  const [cMemo, setCMemo] = useState('');
  const [cSearch, setCSearch] = useState('');
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [noteInput, setNoteInput] = useState('');

  const [toast, setToast] = useState('');
  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2200);
  };

  const handleTxTypeChange = (type) => {
    setTxType(type);
    setTxCategory(type === 'expense' ? EXPENSE_CATEGORIES[0] : INCOME_CATEGORIES[0]);
  };

  const handleAddTransaction = (e) => {
    e.preventDefault();
    const amount = parseAmount(txAmount);
    if (amount <= 0) {
      showToast('금액을 입력해 주세요.');
      return;
    }
    const newItem = {
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: txType,
      date: txDate || getTodayStr(),
      amount,
      category: txCategory,
      payment: txPayment,
      description: txDesc.trim() || txCategory,
      createdAt: new Date().toISOString(),
    };
    setTransactions((prev) => [newItem, ...prev]);
    setSelectedMonth(getMonthKey(newItem.date));
    setTxAmount('');
    setTxDesc('');
    showToast(`${txType === 'income' ? '수입' : '지출'} ${formatKRW(amount)}원이 등록되었습니다.`);
  };

  const handleDeleteTransaction = (id) => {
    setTransactions((prev) => prev.filter((item) => item.id !== id));
    showToast('가계부 내역이 삭제되었습니다.');
  };

  const handleAddCeremony = (e) => {
    e.preventDefault();
    const amount = parseAmount(cAmount);
    if (amount <= 0 || !cName.trim()) {
      showToast('이름과 금액을 모두 입력해 주세요.');
      return;
    }
    const newItem = {
      id: `cer_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: cDate || getTodayStr(),
      direction: cDirection,
      eventType: cEventType,
      amount,
      affiliation: cAffiliation.trim() || '기타',
      name: cName.trim(),
      attended: cAttended,
      memo: cMemo.trim(),
      correctionNotes: [],
      createdAt: new Date().toISOString(),
    };
    setCeremonies((prev) => [newItem, ...prev]);
    setCAmount('');
    setCAffiliation('');
    setCName('');
    setCMemo('');
    showToast('경조사 내역이 영구 보관함에 저장되었습니다.');
  };

  const handleAddCorrectionNote = (id) => {
    if (!noteInput.trim()) return;
    const stamp = new Date().toLocaleDateString('ko-KR');
    setCeremonies((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              correctionNotes: [
                ...(item.correctionNotes || []),
                { text: noteInput.trim(), date: stamp },
              ],
            }
          : item
      )
    );
    setEditingNoteId(null);
    setNoteInput('');
    showToast('원본을 보존한 채 정정 메모가 추가되었습니다.');
  };

  const monthTransactions = useMemo(() => {
    return transactions
      .filter((t) => getMonthKey(t.date) === selectedMonth)
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [transactions, selectedMonth]);

  const bannerSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    monthTransactions.forEach((t) => {
      if (t.type === 'income') income += t.amount;
      else expense += t.amount;
    });
    const balance = income - expense;
    const spendRate = income > 0 ? Math.min(100, Math.round((expense / income) * 100)) : expense > 0 ? 100 : 0;
    return { income, expense, balance, spendRate };
  }, [monthTransactions]);

  const filteredMonthTransactions = useMemo(() => {
    if (txFilter === 'all') return monthTransactions;
    return monthTransactions.filter((t) => t.type === txFilter);
  }, [monthTransactions, txFilter]);

  const ceremonySummary = useMemo(() => {
    let sent = 0;
    let received = 0;
    ceremonies.forEach((c) => {
      if (c.direction === 'send') sent += c.amount;
      else received += c.amount;
    });
    return { sent, received, net: received - sent, count: ceremonies.length };
  }, [ceremonies]);

  const filteredCeremonies = useMemo(() => {
    const q = cSearch.trim().toLowerCase();
    return [...ceremonies]
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.affiliation.toLowerCase().includes(q) ||
          c.eventType.toLowerCase().includes(q) ||
          (c.memo || '').toLowerCase().includes(q)
        );
      });
  }, [ceremonies, cSearch]);

  const stats = useMemo(() => {
    const baseTx = includeCeremonyInStats
      ? monthTransactions
      : monthTransactions.filter((t) => t.category !== '경조사');

    let income = 0;
    let expense = 0;
    const categoryMap = {};
    const paymentMap = {};

    baseTx.forEach((t) => {
      if (t.type === 'income') {
        income += t.amount;
      } else {
        expense += t.amount;
        categoryMap[t.category] = (categoryMap[t.category] || 0) + t.amount;
        paymentMap[t.payment] = (paymentMap[t.payment] || 0) + t.amount;
      }
    });

    const net = income - expense;
    const savingRate = income > 0 ? Math.round((net / income) * 100) : 0;

    const prevKey = shiftMonth(selectedMonth, -1);
    const prevCatMap = {};
    transactions
      .filter(
        (t) =>
          getMonthKey(t.date) === prevKey &&
          t.type === 'expense' &&
          (includeCeremonyInStats || t.category !== '경조사')
      )
      .forEach((t) => {
        prevCatMap[t.category] = (prevCatMap[t.category] || 0) + t.amount;
      });

    const categoryList = Object.entries(categoryMap)
      .map(([category, amount]) => ({
        category,
        amount,
        percent: expense > 0 ? Math.round((amount / expense) * 100) : 0,
        diff: amount - (prevCatMap[category] || 0),
      }))
      .sort((a, b) => b.amount - a.amount);

    const paymentList = Object.entries(paymentMap)
      .map(([payment, amount]) => ({
        payment,
        amount,
        percent: expense > 0 ? Math.round((amount / expense) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    const sixMonths = [];
    for (let i = 5; i >= 0; i--) {
      const mk = shiftMonth(selectedMonth, -i);
      let mInc = 0;
      let mExp = 0;
      transactions
        .filter(
          (t) =>
            getMonthKey(t.date) === mk &&
            (includeCeremonyInStats || t.category !== '경조사')
        )
        .forEach((t) => {
          if (t.type === 'income') mInc += t.amount;
          else mExp += t.amount;
        });
      sixMonths.push({ monthKey: mk, income: mInc, expense: mExp });
    }

    return { income, expense, net, savingRate, categoryList, paymentList, sixMonths };
  }, [transactions, monthTransactions, selectedMonth, includeCeremonyInStats]);

  const exportCeremoniesCSV = () => {
    const header = '날짜,구분,항목,소속,이름,금액,직접참석,메모,정정메모\n';
    const rows = ceremonies
      .map((c) => {
        const notes = (c.correctionNotes || []).map((n) => `[${n.date}] ${n.text}`).join(' / ');
        return [
          c.date,
          c.direction === 'send' ? '보낸금액' : '받은금액',
          c.eventType,
          c.affiliation,
          c.name,
          c.amount,
          c.attended ? '참석' : '미참석',
          (c.memo || '').replace(/,/g, ' '),
          notes.replace(/,/g, ' '),
        ].join(',');
      })
      .join('\n');
    downloadFile('\uFEFF' + header + rows, `경조사_영구보관_${getTodayStr()}.csv`, 'text/csv;charset=utf-8;');
    showToast('경조사 CSV 백업 파일이 다운로드되었습니다.');
  };

  const exportCeremoniesJSON = () => {
    downloadFile(
      JSON.stringify(ceremonies, null, 2),
      `경조사_영구보관_${getTodayStr()}.json`,
      'application/json;charset=utf-8;'
    );
    showToast('경조사 JSON 백업 파일이 다운로드되었습니다.');
  };

  const exportMonthlyCSV = () => {
    const header = '날짜,유형,카테고리,결제수단,내용,금액\n';
    const rows = monthTransactions
      .map((t) =>
        [
          t.date,
          t.type === 'income' ? '수입' : '지출',
          t.category,
          t.payment,
          (t.description || '').replace(/,/g, ' '),
          t.amount,
        ].join(',')
      )
      .join('\n');
    downloadFile('\uFEFF' + header + rows, `가계부_결산_${selectedMonth}.csv`, 'text/csv;charset=utf-8;');
    showToast(`${formatMonthLabel(selectedMonth)} 결산 CSV가 다운로드되었습니다.`);
  };

  const isSurplus = bannerSummary.balance > 0;
  const isDeficit = bannerSummary.balance < 0;
  const bannerClass = isSurplus
    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white'
    : isDeficit
    ? 'bg-gradient-to-r from-rose-600 to-orange-500 text-white'
    : 'bg-slate-800 text-white';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      <aside className="hidden md:flex md:flex-col md:w-60 bg-white border-r border-slate-200 p-5 shrink-0">
        <div className="flex items-center gap-2.5 mb-8">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
            <Wallet size={20} />
          </div>
          <div>
            <h1 className="font-bold text-slate-900 text-base leading-tight">스마트 가계부</h1>
            <p className="text-[11px] text-slate-400">영구 경조사 관리</p>
          </div>
        </div>
        <nav className="flex flex-col gap-1.5">
          {[
            { id: 'ledger', label: '가계부', icon: Wallet },
            { id: 'ceremony', label: '경조사 보관함', icon: HeartHandshake },
            { id: 'stats', label: '월별 결산', icon: PieChart },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition ${
                  active
                    ? 'bg-blue-50 text-blue-600'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon size={18} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="mt-auto pt-6 border-t border-slate-100 text-[11px] text-slate-400 flex items-center gap-1.5">
          <ShieldCheck size={14} className="text-emerald-500" />
          <span>경조사 삭제 불가 보호 중</span>
        </div>
      </aside>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 pt-4 pb-24 md:py-6 md:px-8">
        <section className={`rounded-2xl p-5 shadow-md mb-5 transition-colors ${bannerClass}`}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5 bg-white/15 rounded-full px-2 py-1">
              <button
                onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
                className="p-1 hover:bg-white/20 rounded-full transition"
                aria-label="이전 달"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-sm font-bold px-2">{formatMonthLabel(selectedMonth)}</span>
              <button
                onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
                className="p-1 hover:bg-white/20 rounded-full transition"
                aria-label="다음 달"
              >
                <ChevronRight size={16} />
              </button>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-white/20">
              {isSurplus ? (
                <>
                  <TrendingUp size={13} /> 흑자
                </>
              ) : isDeficit ? (
                <>
                  <TrendingDown size={13} /> 적자
                </>
              ) : (
                <>
                  <Minus size={13} /> 수지균형
                </>
              )}
            </span>
          </div>

          <div className="mb-3">
            <p className="text-xs text-white/80 mb-0.5">당월 수지 합산 (수입 - 지출)</p>
            <p className="text-3xl font-extrabold tracking-tight">
              {isSurplus ? '+' : ''}
              {formatKRW(bannerSummary.balance)}원
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-white/90">
              <span>수입 {formatKRW(bannerSummary.income)}원</span>
              <span>지출 {formatKRW(bannerSummary.expense)}원 ({bannerSummary.spendRate}%)</span>
            </div>
            <div className="w-full h-2 bg-white/25 rounded-full overflow-hidden">
              <div
                className="h-full bg-white rounded-full transition-all duration-300"
                style={{ width: `${bannerSummary.spendRate}%` }}
              />
            </div>
          </div>
        </section>

        {activeTab === 'ledger' && (
          <div className="space-y-5">
            <form
              onSubmit={handleAddTransaction}
              className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">내역 간편 입력</h2>
                <div className="inline-flex bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => handleTxTypeChange('expense')}
                    className={`px-4 py-1.5 rounded-lg text-xs font-bold transition ${
                      txType === 'expense'
                        ? 'bg-rose-500 text-white shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    지출
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTxTypeChange('income')}
                    className={`px-4 py-1.5 rounded-lg text-xs font-bold transition ${
                      txType === 'income'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    수입
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">날짜</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">금액 (원)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={txAmount ? formatKRW(parseAmount(txAmount)) : ''}
                    onChange={(e) => setTxAmount(e.target.value.replace(/[^0-9]/g, ''))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">카테고리</label>
                  <select
                    value={txCategory}
                    onChange={(e) => setTxCategory(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {(txType === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">결제 방법</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {PAYMENT_METHODS.map((pm) => {
                      const active = txPayment === pm.id;
                      return (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => setTxPayment(pm.id)}
                          className={`py-2 rounded-lg text-[11px] font-semibold border transition ${
                            active
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {pm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">내용</label>
                <input
                  type="text"
                  placeholder="예: 점심 식사, 커피, 월급 등"
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm transition"
              >
                <Plus size={18} />
                <span>{txType === 'income' ? '수입 추가' : '지출 추가'}</span>
              </button>
            </form>

            <section className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-slate-900">
                  {formatMonthLabel(selectedMonth)} 내역 ({filteredMonthTransactions.length}건)
                </h2>
                <div className="flex gap-1 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
                  {[
                    { id: 'all', label: '전체' },
                    { id: 'expense', label: '지출' },
                    { id: 'income', label: '수입' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setTxFilter(f.id)}
                      className={`px-2.5 py-1 rounded-md transition ${
                        txFilter === f.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredMonthTransactions.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  등록된 내역이 없습니다. 위에서 첫 내역을 입력해 보세요!
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {filteredMonthTransactions.map((item) => (
                    <li key={item.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-800 truncate">
                            {item.description}
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                            {item.category}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          {item.date} · {item.payment}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-sm font-extrabold ${
                            item.type === 'income' ? 'text-blue-600' : 'text-rose-500'
                          }`}
                        >
                          {item.type === 'income' ? '+' : '-'}
                          {formatKRW(item.amount)}원
                        </span>
                        <button
                          onClick={() => handleDeleteTransaction(item.id)}
                          className="p-1.5 text-slate-300 hover:text-rose-500 rounded-lg transition"
                          title="삭제"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {activeTab === 'ceremony' && (
          <div className="space-y-5">
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="p-2 bg-amber-100 text-amber-700 rounded-xl shrink-0">
                  <Lock size={18} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-amber-900">영구 보관 잠금 활성 (삭제 불가)</h2>
                  <p className="text-xs text-amber-700 mt-0.5">
                    경조사 히스토리는 어떠한 경우에도 삭제되지 않습니다. 수정이 필요하면 원본을 보존한 채 정정 메모를 추가하세요.
                  </p>
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={exportCeremoniesCSV}
                  className="inline-flex items-center gap-1 px-3 py-2 bg-white border border-amber-200 rounded-xl text-xs font-bold text-amber-900 hover:bg-amber-100 transition"
                >
                  <Download size={14} /> CSV 백업
                </button>
                <button
                  onClick={exportCeremoniesJSON}
                  className="inline-flex items-center gap-1 px-3 py-2 bg-white border border-amber-200 rounded-xl text-xs font-bold text-amber-900 hover:bg-amber-100 transition"
                >
                  <Download size={14} /> JSON
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
                <p className="text-[11px] font-semibold text-slate-400">보낸 총액</p>
                <p className="text-base sm:text-lg font-extrabold text-rose-500 mt-1">
                  {formatKRW(ceremonySummary.sent)}원
                </p>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
                <p className="text-[11px] font-semibold text-slate-400">받은 총액</p>
                <p className="text-base sm:text-lg font-extrabold text-blue-600 mt-1">
                  {formatKRW(ceremonySummary.received)}원
                </p>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
                <p className="text-[11px] font-semibold text-slate-400">누적 건수</p>
                <p className="text-base sm:text-lg font-extrabold text-slate-800 mt-1">
                  {ceremonySummary.count}건
                </p>
              </div>
            </div>

            <form
              onSubmit={handleAddCeremony}
              className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">경조사 기록 추가</h3>
                <div className="inline-flex bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setCDirection('send')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      cDirection === 'send' ? 'bg-rose-500 text-white shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    보낸 금액
                  </button>
                  <button
                    type="button"
                    onClick={() => setCDirection('receive')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      cDirection === 'receive' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    받은 금액
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">날짜</label>
                  <input
                    type="date"
                    value={cDate}
                    onChange={(e) => setCDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">항목</label>
                  <select
                    value={cEventType}
                    onChange={(e) => setCEventType(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {['결혼식', '장례식', '돌잔치', '칠순/팔순', '출산', '승진/개업', '기타'].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">소속</label>
                  <input
                    type="text"
                    placeholder="예: 회사, 동창, 친척"
                    value={cAffiliation}
                    onChange={(e) => setCAffiliation(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">이름</label>
                  <input
                    type="text"
                    placeholder="이름 입력"
                    value={cName}
                    onChange={(e) => setCName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">금액 (원)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="100,000"
                    value={cAmount ? formatKRW(parseAmount(cAmount)) : ''}
                    onChange={(e) => setCAmount(e.target.value.replace(/[^0-9]/g, ''))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-right focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={cAttended}
                    onChange={(e) => setCAttended(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                  />
                  직접 참석함
                </label>
                <input
                  type="text"
                  placeholder="메모 (장소, 관계 등 선택 사항)"
                  value={cMemo}
                  onChange={(e) => setCMemo(e.target.value)}
                  className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center gap-1.5 transition"
              >
                <Lock size={15} />
                <span>영구 보관함에 저장</span>
              </button>
            </form>

            <section className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <h3 className="text-base font-bold text-slate-900">전체 경조사 히스토리</h3>
                <div className="relative">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="이름, 소속 검색..."
                    value={cSearch}
                    onChange={(e) => setCSearch(e.target.value)}
                    className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 w-full sm:w-52"
                  />
                </div>
              </div>

              {filteredCeremonies.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  보관된 경조사 내역이 없습니다.
                </div>
              ) : (
                <ul className="space-y-3">
                  {filteredCeremonies.map((c) => (
                    <li
                      key={c.id}
                      className="p-4 rounded-xl border border-slate-100 bg-slate-50/70"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-slate-900 text-sm">{c.name}</span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                              {c.affiliation}
                            </span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
                              {c.eventType}
                            </span>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                c.attended
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {c.attended ? '직접 참석' : '미참석'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1">
                            {c.date}
                            {c.memo ? ` · ${c.memo}` : ''}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p
                            className={`text-sm font-extrabold ${
                              c.direction === 'receive' ? 'text-blue-600' : 'text-rose-500'
                            }`}
                          >
                            {c.direction === 'receive' ? '+' : '-'}
                            {formatKRW(c.amount)}원
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {c.direction === 'receive' ? '받음' : '보냄'}
                          </p>
                        </div>
                      </div>

                      {(c.correctionNotes || []).length > 0 && (
                        <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 space-y-1">
                          {c.correctionNotes.map((n, idx) => (
                            <p key={idx} className="text-xs text-amber-800 flex items-start gap-1">
                              <FileText size={12} className="mt-0.5 shrink-0" />
                              <span>
                                <strong>정정({n.date}):</strong> {n.text}
                              </span>
                            </p>
                          ))}
                        </div>
                      )}

                      <div className="mt-2.5 flex justify-end">
                        {editingNoteId === c.id ? (
                          <div className="flex items-center gap-1.5 w-full">
                            <input
                              type="text"
                              placeholder="정정 내용 입력 (원본은 유지됩니다)"
                              value={noteInput}
                              onChange={(e) => setNoteInput(e.target.value)}
                              className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                            />
                            <button
                              onClick={() => handleAddCorrectionNote(c.id)}
                              className="p-1.5 bg-blue-600 text-white rounded-lg"
                              title="저장"
                            >
                              <Check size={14} />
                            </button>
                            <button
                              onClick={() => {
                                setEditingNoteId(null);
                                setNoteInput('');
                              }}
                              className="p-1.5 bg-slate-200 text-slate-600 rounded-lg"
                              title="취소"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => {
                              setEditingNoteId(c.id);
                              setNoteInput('');
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-blue-600"
                          >
                            <Edit3 size={12} /> 정정 메모 추가
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {activeTab === 'stats' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 bg-white px-3.5 py-2 rounded-xl border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCeremonyInStats}
                  onChange={(e) => setIncludeCeremonyInStats(e.target.checked)}
                  className="rounded text-blue-600"
                />
                통계에 경조사 항목 포함
              </label>
              <button
                onClick={exportMonthlyCSV}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Download size={14} /> {formatMonthLabel(selectedMonth)} CSV 저장
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
                <p className="text-[11px] font-semibold text-slate-400">총 수입</p>
                <p className="text-base font-extrabold text-blue-600 mt-1">
                  {formatKRW(stats.income)}원
                </p>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
                <p className="text-[11px] font-semibold text-slate-400">총 지출</p>
                <p className="text-base font-extrabold text-rose-500 mt-1">
                  {formatKRW(stats.expense)}원
                </p>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
                <p className="text-[11px] font-semibold text-slate-400">순수익</p>
                <p
                  className={`text-base font-extrabold mt-1 ${
                    stats.net >= 0 ? 'text-emerald-600' : 'text-rose-500'
                  }`}
                >
                  {stats.net > 0 ? '+' : ''}
                  {formatKRW(stats.net)}원
                </p>
              </div>
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
                <p className="text-[11px] font-semibold text-slate-400">저축률</p>
                <p className="text-base font-extrabold text-slate-800 mt-1">{stats.savingRate}%</p>
              </div>
            </div>

            <section className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 mb-4">카테고리별 지출 현황</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
                <SimpleDonutChart data={stats.categoryList} total={stats.expense} />
                <ul className="space-y-2.5">
                  {stats.categoryList.length === 0 ? (
                    <li className="text-sm text-slate-400">표시할 지출 항목이 없습니다.</li>
                  ) : (
                    stats.categoryList.map((item, idx) => (
                      <li key={item.category} className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                          />
                          <span className="font-semibold text-slate-700">{item.category}</span>
                          <span className="text-xs text-slate-400">{item.percent}%</span>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-slate-900">
                            {formatKRW(item.amount)}원
                          </span>
                          {item.diff !== 0 && (
                            <span
                              className={`block text-[10px] font-semibold ${
                                item.diff > 0 ? 'text-rose-500' : 'text-emerald-600'
                              }`}
                            >
                              전월 대비 {item.diff > 0 ? '+' : ''}
                              {formatKRW(item.diff)}원
                            </span>
                          )}
                        </div>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </section>

            <section className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 mb-4">결제 방법별 지출 비중</h3>
              {stats.paymentList.length === 0 ? (
                <p className="text-sm text-slate-400">지출 데이터가 없습니다.</p>
              ) : (
                <div className="space-y-3">
                  {stats.paymentList.map((p) => (
                    <div key={p.payment}>
                      <div className="flex justify-between text-xs font-semibold mb-1">
                        <span className="text-slate-700">{p.payment}</span>
                        <span className="text-slate-900">
                          {formatKRW(p.amount)}원 ({p.percent}%)
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-500 rounded-full"
                          style={{ width: `${p.percent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-base font-bold text-slate-900">최근 6개월 수입/지출 추이</h3>
                <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-blue-500" /> 수입
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-rose-400" /> 지출
                  </span>
                </div>
              </div>
              <SixMonthBarChart series={stats.sixMonths} />
            </section>
          </div>
        )}
      </main>

      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 flex items-center justify-around py-2 z-20">
        {[
          { id: 'ledger', label: '가계부', icon: Wallet },
          { id: 'ceremony', label: '경조사', icon: HeartHandshake },
          { id: 'stats', label: '월별 결산', icon: PieChart },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center gap-0.5 px-4 py-1 rounded-xl text-[11px] font-bold transition ${
                active ? 'text-blue-600' : 'text-slate-400'
              }`}
            >
              <Icon size={20} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-full shadow-lg z-30">
          {toast}
        </div>
      )}
    </div>
  );
}
