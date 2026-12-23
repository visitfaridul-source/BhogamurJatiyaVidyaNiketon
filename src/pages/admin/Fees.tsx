import { useState, useMemo } from 'react';
import { Search, Wallet, DollarSign, FileText, Printer, X, CheckCircle, Landmark, Banknote, ScanFace, Edit2, Trash2, RotateCcw, AlertCircle, CreditCard } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { useSchool } from '@/context/SchoolContext';
import { useWebsite } from '@/context/WebsiteContext';
import { useConfirm } from '@/context/ConfirmationContext';
import AnnualFeeCardStudio from '@/components/fees/AnnualFeeCardStudio';

const initialMockTransactions: any[] = [];

export default function Fees() {
  const { settings, updateSettings } = useWebsite();
  const { confirm } = useConfirm();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Paid' | 'Pending' | 'Overdue'>('ALL');
  const [isCollectModalOpen, setIsCollectModalOpen] = useState(false);
  const [isFeeCardStudioOpen, setIsFeeCardStudioOpen] = useState(false);
  const { students, feesTransactions: transactions, saveFeeTransaction, deleteFeeTransaction } = useSchool();
  
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editTx, setEditTx] = useState<any>(null);

  const openEditModal = (tx: any) => {
    setEditTx({ ...tx });
    setIsEditModalOpen(true);
  };

  const handleEditModalChange = (field: string, value: any) => {
    setEditTx((prev: any) => ({ ...prev, [field]: value }));
  };

  const saveEditModal = () => {
    const updatedTx = {
      ...editTx,
      amount: Number(editTx.amount) || 0
    };
    saveFeeTransaction(updatedTx);
    setIsEditModalOpen(false);
    setEditTx(null);
  };

  const handleDelete = async (id: string) => {
    const isConfirmed = await confirm({
      title: 'Delete Transaction Record',
      message: 'Are you sure you want to delete this transaction record? This action cannot be undone.',
      variant: 'danger',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel'
    });
    if (isConfirmed) {
      deleteFeeTransaction(id);
    }
  };
  
  // Calculate dynamic metric totals on the fly
  const totalCollectedSum = useMemo(() => {
    return transactions.filter(tx => tx.status === 'Paid').reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
  }, [transactions]);

  const totalPendingSum = useMemo(() => {
    return transactions.filter(tx => tx.status === 'Pending' || tx.status === 'Overdue').reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
  }, [transactions]);

  const totalReceiptsCount = useMemo(() => {
    return transactions.length;
  }, [transactions]);

  const paidCount = useMemo(() => transactions.filter(tx => tx.status === 'Paid').length, [transactions]);
  const pendingCount = useMemo(() => transactions.filter(tx => tx.status === 'Pending').length, [transactions]);
  const overdueCount = useMemo(() => transactions.filter(tx => tx.status === 'Overdue').length, [transactions]);
  const defaultersCount = pendingCount + overdueCount;
  const collectionPct = Math.min(Math.round((totalCollectedSum / 5000000) * 100), 100);

  const filteredTransactions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (statusFilter !== 'ALL' && tx.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(tx.id || '').toLowerCase().includes(q) ||
        String(tx.student || '').toLowerCase().includes(q) ||
        String(tx.class || '').toLowerCase().includes(q) ||
        String(tx.type || '').toLowerCase().includes(q) ||
        String(tx.mode || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, searchTerm, statusFilter]);

  const filteredTotalSum = useMemo(
    () => filteredTransactions.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0),
    [filteredTransactions]
  );
  
  // Collect Payment Form State
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [feeHeads, setFeeHeads] = useState({
    tuition: 4500,
    transport: 1500,
    development: 1000,
    library: 500,
    lateFine: 0
  });
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [receiptGenerated, setReceiptGenerated] = useState(false);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
  };

  const totalFee: number = (Object.values(feeHeads) as number[]).reduce((a, b) => a + (Number(b) || 0), 0);

  const selectedStudent = students.find(s => s.id === selectedStudentId);

  const handlePrintReceipt = () => {
    window.print();
  };

  const handleCollect = () => {
    if (selectedStudent) {
      const newTx = {
        id: `INV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        student: selectedStudent.name,
        studentId: selectedStudent.id || '',
        class: selectedStudent.class,
        amount: totalFee,
        date: new Date().toISOString(),
        type: 'Term Fee Collection',
        status: 'Paid',
        mode: paymentMode
      };
      saveFeeTransaction(newTx);
    }
    setReceiptGenerated(true);
  };

  const resetModal = () => {
    setIsCollectModalOpen(false);
    setReceiptGenerated(false);
    setSelectedStudentId('');
    setFeeHeads({ tuition: 4500, transport: 1500, development: 1000, library: 500, lateFine: 0 });
  };

  // Generate Challan Form State
  const [isChallanModalOpen, setIsChallanModalOpen] = useState(false);
  const [challanType, setChallanType] = useState<'individual' | 'bulk'>('individual');
  const [challanSelectedClass, setChallanSelectedClass] = useState('');
  const [challanSelectedStudentId, setChallanSelectedStudentId] = useState('');
  const [challansGenerated, setChallansGenerated] = useState(false);
  const [generatedChallans, setGeneratedChallans] = useState<any[]>([]);

  const [challanError, setChallanError] = useState('');

  // Print Receipt Form State
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [selectedReceiptTx, setSelectedReceiptTx] = useState<any>(null);

  const openReceiptModal = (tx: any) => {
    setSelectedReceiptTx(tx);
    setIsReceiptModalOpen(true);
  };
  
  const closeReceiptModal = () => {
    setIsReceiptModalOpen(false);
    setSelectedReceiptTx(null);
  };

  const uniqueClasses = ['Nursery', 'LKG', 'UKG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'];

  const handleGenerateChallan = () => {
    setChallanError('');
    let targetStudents: any[] = [];
    if (challanType === 'individual' && challanSelectedStudentId) {
      const s = students.find((s) => s.id === challanSelectedStudentId);
      if (s) targetStudents.push(s);
    } else if (challanType === 'bulk' && challanSelectedClass) {
      targetStudents = students.filter((s) => s.class === challanSelectedClass);
    }
    
    if (targetStudents.length > 0) {
      setGeneratedChallans(targetStudents);
      setChallansGenerated(true);
    } else {
      setChallanError('No students found for the selected criteria.');
    }
  };

  const handlePrintChallans = () => {
    window.print();
  };

  const resetChallanModal = () => {
    setIsChallanModalOpen(false);
    setChallansGenerated(false);
    setGeneratedChallans([]);
    setChallanSelectedStudentId('');
    setChallanSelectedClass('');
    setChallanError('');
  };

  return (
    <div className="space-y-6 animate-fade-in print:bg-white print:m-0 print:p-0">
      
      {/* Target area for printing receipt only */}
      {receiptGenerated && selectedStudent && (
        <div id="receipt-print-zone" className="hidden print:block print:static w-full bg-white text-slate-900 p-8 z-[9999] min-h-screen">
          <style>{`
            @media print {
              @page { size: A4 auto; margin: 10mm; }
              body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: white; margin: 0; padding: 0; overflow: visible !important; }
              body * { visibility: hidden; }
              #receipt-print-zone, #receipt-print-zone * { visibility: visible; }
              #receipt-print-zone { position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; margin: 0 !important; }
            }
          `}</style>
            <div className="max-w-2xl mx-auto border-2 border-slate-800 p-8 rounded-xl">
               <div className="text-center border-b-2 border-slate-800 pb-6 mb-6">
                 {settings.logoUrl && (
                    <img src={settings.logoUrl} alt="Logo" className="h-16 mx-auto mb-4 object-contain grayscale" />
                 )}
                 <h1 className="text-3xl font-bold uppercase tracking-wider mb-2">{settings.schoolName || "Bhogamur Jatiya Vidya Niketon"}</h1>
                 <p className="text-sm">{settings.address || "Sector 62, Gurugram, Haryana - 122018"}</p>
                 <p className="text-sm">Phone: {settings.phone} | Email: {settings.email}</p>
                 <h2 className="text-xl font-bold mt-4 uppercase underline decoration-2 underline-offset-4">Fee Receipt</h2>
               </div>

               <div className="flex justify-between mb-8 text-sm">
                 <div>
                   <p><span className="font-semibold">Receipt No:</span> REC-{Math.floor(Math.random() * 10000)}</p>
                   <p><span className="font-semibold">Date:</span> {format(new Date(), 'dd MMM yyyy')}</p>
                 </div>
                 <div className="text-right">
                   <p><span className="font-semibold">Payment Mode:</span> {paymentMode}</p>
                   {paymentMode !== 'Cash' && <p><span className="font-semibold">Ref No:</span> TXN{Math.floor(Math.random() * 999999)}</p>}
                 </div>
               </div>

               <div className="grid grid-cols-2 gap-4 mb-8 text-sm border p-4 rounded-lg bg-slate-50">
                 <p><span className="font-semibold">Student Name:</span> {selectedStudent.name}</p>
                 <p><span className="font-semibold">Admission No:</span> {selectedStudent.id}</p>
                 <p><span className="font-semibold">Class & Section:</span> {selectedStudent.class}</p>
                 <p><span className="font-semibold">Father's Name:</span> Mr. {selectedStudent.parentName || 'Guardian'}</p>
               </div>

               <table className="w-full mb-8 text-sm border-collapse">
                 <thead>
                   <tr className="border-b-2 border-slate-800">
                     <th className="text-left py-2">S.No.</th>
                     <th className="text-left py-2">Fee Head / Description</th>
                     <th className="text-right py-2">Amount (₹)</th>
                   </tr>
                 </thead>
                 <tbody>
                   <tr className="border-b border-slate-200">
                     <td className="py-2">1</td>
                     <td className="py-2">Tuition Fee</td>
                     <td className="text-right py-2">{feeHeads.tuition}</td>
                   </tr>
                   <tr className="border-b border-slate-200">
                     <td className="py-2">2</td>
                     <td className="py-2">Transport Fee</td>
                     <td className="text-right py-2">{feeHeads.transport}</td>
                   </tr>
                   <tr className="border-b border-slate-200">
                     <td className="py-2">3</td>
                     <td className="py-2">Annual Development Fund</td>
                     <td className="text-right py-2">{feeHeads.development}</td>
                   </tr>
                   <tr className="border-b border-slate-200">
                     <td className="py-2">4</td>
                     <td className="py-2">Library Fee</td>
                     <td className="text-right py-2">{feeHeads.library}</td>
                   </tr>
                   {feeHeads.lateFine > 0 && (
                     <tr className="border-b border-slate-200">
                       <td className="py-2">5</td>
                       <td className="py-2">Late Fine</td>
                       <td className="text-right py-2">{feeHeads.lateFine}</td>
                     </tr>
                   )}
                 </tbody>
                 <tfoot>
                   <tr className="font-bold text-lg border-t-2 border-slate-800">
                     <td colSpan={2} className="py-4 text-right pr-4">Total Amount Paid:</td>
                     <td className="text-right py-4">{formatCurrency(totalFee)}</td>
                   </tr>
                 </tfoot>
               </table>

               <div className="flex justify-between mt-16 pt-8 border-t border-slate-300">
                 <div className="text-center">
                   <p className="mb-8">_____________________</p>
                   <p className="text-xs font-semibold">Cashier / Accountant</p>
                 </div>
                 <div className="text-center">
                   <p className="mb-4">This is a system generated receipt.</p>
                   <p className="text-xs font-bold text-slate-500">School Seal / Stamp Not Required</p>
                 </div>
               </div>
            </div>
        </div>
      )}

      {/* Main UI (Hidden on Print) */}
      <div className="print:hidden space-y-2">
        {/* Band 1: Unified Dark Gradient Command Header + Inline Clickable KPIs + Vibrant Actions */}
        <div className="rounded-xl bg-gradient-to-r from-slate-950 via-indigo-950 to-purple-950 shadow-md overflow-hidden border border-indigo-900/60">
          <div className="h-[2px] w-full bg-gradient-to-r from-cyan-400 via-fuchsia-500 to-amber-400" />
          <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 shrink-0">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-500 flex items-center justify-center shadow-sm shrink-0">
                <Wallet className="w-4 h-4 text-white" />
              </div>
              <h1 className="text-sm font-black text-white tracking-tight leading-none whitespace-nowrap">
                Fees &amp; Billing
              </h1>
            </div>

            {/* Inline Clickable Colorized KPI Tiles */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === 'Paid' ? 'ALL' : 'Paid')}
                className={cn(
                  "px-2.5 py-1 rounded-lg border transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-2",
                  statusFilter === 'Paid'
                    ? "bg-emerald-500/35 border-emerald-300/80"
                    : "bg-emerald-500/18 border-emerald-400/35 hover:bg-emerald-500/25"
                )}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">Collected</span>
                <span className="text-xs font-black text-white font-mono tabular-nums">{formatCurrency(totalCollectedSum)}</span>
                <span className="hidden sm:flex items-center gap-1">
                  <span className="w-12 h-1.5 rounded-full bg-black/30 overflow-hidden">
                    <span className="block h-full rounded-full bg-gradient-to-r from-emerald-300 to-cyan-300" style={{ width: `${collectionPct}%` }} />
                  </span>
                  <span className="text-[10px] font-bold text-emerald-200 tabular-nums">{collectionPct}%</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === 'Pending' ? 'ALL' : 'Pending')}
                className={cn(
                  "px-2 py-1 rounded-lg border transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5",
                  statusFilter === 'Pending'
                    ? "bg-amber-500/40 border-amber-300/80"
                    : "bg-amber-500/18 border-amber-400/35 hover:bg-amber-500/25"
                )}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200">Dues</span>
                <span className="text-xs font-black text-white font-mono tabular-nums">{formatCurrency(totalPendingSum)}</span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter(statusFilter === 'Overdue' ? 'ALL' : 'Overdue')}
                className={cn(
                  "px-2 py-1 rounded-lg border transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5",
                  statusFilter === 'Overdue'
                    ? "bg-rose-500/40 border-rose-300/80"
                    : "bg-rose-500/18 border-rose-400/35 hover:bg-rose-500/25"
                )}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-200">Defaulters</span>
                <span className="text-xs font-black text-rose-100 font-mono tabular-nums">{defaultersCount}</span>
              </button>

              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className={cn(
                  "px-2 py-1 rounded-lg border transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5",
                  statusFilter === 'ALL'
                    ? "bg-indigo-500/40 border-cyan-400/70"
                    : "bg-white/10 border-white/20 hover:bg-white/15"
                )}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-200">Receipts</span>
                <span className="text-xs font-black text-white font-mono tabular-nums">{totalReceiptsCount}</span>
              </button>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => setIsFeeCardStudioOpen(true)}
                className="h-7 flex items-center gap-1 bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:from-violet-400 hover:to-fuchsia-400 text-white px-2.5 rounded-lg text-[11px] font-bold transition-all shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
                title="Annual Fee Card (2 per A4 with HSLC & HS Toppers)"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Fee Card</span>
              </button>
              <button
                onClick={() => setIsChallanModalOpen(true)}
                className="h-7 flex items-center gap-1 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white px-2.5 rounded-lg text-[11px] font-bold transition-all shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Challan</span>
              </button>
              <button
                onClick={() => setIsCollectModalOpen(true)}
                className="h-7 flex items-center gap-1 bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-white px-2.5 rounded-lg text-[11px] font-bold transition-all shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>Collect Payment</span>
              </button>
            </div>
          </div>
        </div>

        {/* Band 2 + Dense Excel-Style Transactions Workspace */}
        <div className="bg-white rounded-xl border border-indigo-200/80 shadow-sm overflow-hidden flex flex-col h-[calc(100vh-132px)]">
          {/* Single-Row Unified Colorized Toolbar */}
          <div className="px-2 py-1.5 border-b border-indigo-200/80 flex flex-wrap items-center justify-between gap-1.5 bg-gradient-to-r from-slate-50 via-indigo-50/50 to-cyan-50/50">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-indigo-400 absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search receipt no, student, class..."
                className="w-full h-7 pl-7 pr-6 bg-white border border-indigo-200 rounded-lg text-[11px] font-medium focus:outline-none focus:border-indigo-500 transition-colors"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-600 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {[
                { id: 'ALL' as const, label: 'All', count: totalReceiptsCount, active: 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white border-indigo-600', idle: 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50' },
                { id: 'Paid' as const, label: 'Paid', count: paidCount, active: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white border-emerald-600', idle: 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50' },
                { id: 'Pending' as const, label: 'Pending', count: pendingCount, active: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white border-amber-500', idle: 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50' },
                { id: 'Overdue' as const, label: 'Overdue', count: overdueCount, active: 'bg-gradient-to-r from-rose-600 to-pink-600 text-white border-rose-600', idle: 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStatusFilter(item.id)}
                  className={cn(
                    "h-7 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0",
                    statusFilter === item.id ? `${item.active} shadow-sm` : item.idle
                  )}
                >
                  <span>{item.label}</span>
                  <span className={cn("font-mono text-[10px] tabular-nums", statusFilter === item.id ? "text-white/90" : "opacity-75")}>
                    {item.count}
                  </span>
                </button>
              ))}

              {(searchTerm.trim() !== '' || statusFilter !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setStatusFilter('ALL');
                  }}
                  className="h-7 px-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          <div className="overflow-auto flex-1">
            <table className="w-full text-left text-[11px] whitespace-nowrap border-collapse border border-slate-300 [&_th]:border [&_th]:border-slate-300/60 [&_td]:border [&_td]:border-slate-300">
              <thead className="bg-gradient-to-r from-indigo-900 via-blue-900 to-cyan-800 text-white sticky top-0 z-10">
                <tr>
                  <th className="px-2.5 py-1.5 font-bold uppercase tracking-wider text-[10px] w-32">Receipt No.</th>
                  <th className="px-2.5 py-1.5 font-bold uppercase tracking-wider text-[10px]">Student &amp; Class</th>
                  <th className="px-2.5 py-1.5 font-bold uppercase tracking-wider text-[10px]">Fee Head</th>
                  <th className="px-2.5 py-1.5 font-bold uppercase tracking-wider text-[10px] w-36">Date</th>
                  <th className="px-2.5 py-1.5 font-bold uppercase tracking-wider text-[10px] w-28">Mode</th>
                  <th className="px-2.5 py-1.5 font-bold uppercase tracking-wider text-[10px] text-right w-28">Amount</th>
                  <th className="px-2 py-1.5 font-bold uppercase tracking-wider text-[10px] text-center w-24">Status</th>
                  <th className="px-2 py-1.5 font-bold uppercase tracking-wider text-[10px] text-center w-32">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.map((tx, idx) => (
                  <tr
                    key={tx.id}
                    className={cn(
                      "transition-colors hover:bg-indigo-50/75",
                      idx % 2 === 0 ? "bg-white" : "bg-slate-50/70"
                    )}
                  >
                    <td className="px-2.5 py-1 font-mono font-bold text-indigo-800 bg-indigo-50/35 tabular-nums">
                      {tx.id}
                    </td>
                    <td className="px-2.5 py-1">
                      <span className="font-bold text-slate-900">{tx.student}</span>
                      <span className="ml-2 text-[10px] font-semibold text-teal-700">{tx.class}</span>
                    </td>
                    <td className="px-2.5 py-1 font-medium text-slate-700">
                      {tx.type}
                    </td>
                    <td className="px-2.5 py-1 font-semibold text-slate-700 tabular-nums">
                      {tx.date ? format(new Date(tx.date), 'dd MMM, yyyy') : '-'}
                    </td>
                    <td className="px-2.5 py-1 font-semibold text-slate-700">
                      <span className="inline-flex items-center gap-1">
                        {tx.mode === 'UPI' && <ScanFace className="w-3 h-3 text-emerald-600" />}
                        {tx.mode === 'Cash' && <Banknote className="w-3 h-3 text-amber-600" />}
                        {(tx.mode === 'Bank Transfer' || tx.mode === 'Cheque') && <Landmark className="w-3 h-3 text-blue-600" />}
                        {tx.mode && tx.mode !== '-' ? tx.mode : 'Unpaid'}
                      </span>
                    </td>
                    <td className="px-2.5 py-1 text-right font-black text-slate-900 font-mono tabular-nums bg-emerald-50/25">
                      {formatCurrency(Number(tx.amount) || 0)}
                    </td>
                    <td className={cn(
                      "px-2 py-1 text-center font-bold",
                      tx.status === 'Paid'
                        ? "bg-emerald-50/85 text-emerald-700"
                        : tx.status === 'Pending'
                          ? "bg-amber-50/85 text-amber-800"
                          : "bg-rose-50/85 text-rose-700"
                    )}>
                      {tx.status}
                    </td>
                    <td className="px-1.5 py-1 text-center">
                      <div className="inline-flex items-center justify-center gap-1">
                        {tx.status === 'Paid' ? (
                          <button
                            onClick={() => openReceiptModal(tx)}
                            className="h-6 px-1.5 inline-flex items-center gap-1 bg-gradient-to-br from-indigo-500 to-blue-600 hover:from-indigo-400 hover:to-blue-500 text-white rounded-md transition-all text-[10px] font-bold cursor-pointer shadow-xs whitespace-nowrap"
                            title="Print Receipt"
                          >
                            <Printer className="w-3 h-3" />
                            <span>Receipt</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              const matchedStudent = students.find(s => s.name === tx.student);
                              if (matchedStudent) {
                                setSelectedStudentId(matchedStudent.id);
                              }
                              setIsCollectModalOpen(true);
                            }}
                            className="h-6 px-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-[10px] font-bold rounded-md transition-all cursor-pointer shadow-xs whitespace-nowrap"
                          >
                            Pay Now
                          </button>
                        )}
                        <button
                          onClick={() => openEditModal(tx)}
                          className="w-6 h-6 inline-flex items-center justify-center bg-gradient-to-br from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white rounded-md transition-all cursor-pointer shadow-xs"
                          title="Edit"
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => handleDelete(tx.id)}
                          className="w-6 h-6 inline-flex items-center justify-center bg-gradient-to-br from-rose-500 to-pink-600 hover:from-rose-400 hover:to-pink-500 text-white rounded-md transition-all cursor-pointer shadow-xs"
                          title="Delete"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredTransactions.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-500 bg-slate-50/40 font-medium">
                      No transactions match your current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Compact Summary Footer */}
          <div className="px-3 py-1.5 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-cyan-50/40 border-t border-indigo-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 tabular-nums">
            <span>
              Showing <strong className="text-slate-900">{filteredTransactions.length}</strong> of <strong className="text-indigo-700">{transactions.length}</strong> transactions
            </span>
            <div className="flex items-center gap-3">
              <span className="text-emerald-700">Paid: <strong>{paidCount}</strong></span>
              <span className="text-amber-700">Pending: <strong>{pendingCount}</strong></span>
              <span className="text-rose-700">Overdue: <strong>{overdueCount}</strong></span>
              <span className="text-indigo-800">Shown Total: <strong className="font-mono">{formatCurrency(filteredTotalSum)}</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* Collect Payment Modal */}
      {isCollectModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 bg-slate-900/60 backdrop-blur-sm print:hidden">
          <div className="bg-white rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] border border-indigo-200">
            <div className="px-4 py-2.5 bg-gradient-to-r from-slate-950 via-indigo-950 to-purple-950 flex justify-between items-center">
              <div>
                <h3 className="font-black text-sm text-white">Collect Fee Payment</h3>
                <p className="text-[11px] text-cyan-200">Record payment &amp; generate receipt</p>
              </div>
              <button onClick={resetModal} className="w-7 h-7 rounded-lg bg-rose-500/90 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto w-full">
              {!receiptGenerated ? (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-indigo-50/55 border border-indigo-200/70">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-indigo-800 mb-1.5">Select Student</label>
                    <select
                      value={selectedStudentId}
                      onChange={(e) => setSelectedStudentId(e.target.value)}
                      className="w-full h-9 bg-white border border-indigo-200 rounded-lg px-3 focus:outline-none focus:border-indigo-500 text-xs font-semibold"
                    >
                      <option value="">Choose student by Name or Admission No...</option>
                      {students.map(s => (
                        <option key={s.id} value={s.id}>{s.name} ({s.id}) - {s.class}</option>
                      ))}
                    </select>
                  </div>

                  {selectedStudent && (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="p-2.5 bg-sky-50/70 rounded-xl border border-sky-200/80">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-sky-700">Student</p>
                          <p className="font-bold text-xs text-slate-900 truncate">{selectedStudent.name}</p>
                          <p className="text-[11px] text-slate-600">{selectedStudent.class}</p>
                        </div>
                        <div className="p-2.5 bg-emerald-50/75 rounded-xl border border-emerald-200/80">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Arrears Status</p>
                          <p className="font-bold text-xs text-slate-900 font-mono tabular-nums">{formatCurrency(0)}</p>
                          <p className="text-[11px] text-emerald-700 font-semibold">All clear up to last month</p>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-emerald-50/45 border border-emerald-200/80 space-y-1.5">
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5 mb-1">
                          <Wallet className="w-3.5 h-3.5 text-emerald-600" /> Fee Breakup
                        </h4>
                        {[
                          { key: 'tuition' as const, label: 'Tuition Fee', rose: false },
                          { key: 'transport' as const, label: 'Transport Fee', rose: false },
                          { key: 'development' as const, label: 'Annual Development', rose: false },
                          { key: 'library' as const, label: 'Library Fee', rose: false },
                          { key: 'lateFine' as const, label: 'Late Fine', rose: true },
                        ].map((item) => (
                          <div key={item.key} className={cn(
                            "flex justify-between items-center px-2.5 py-1.5 rounded-lg border",
                            item.rose ? "bg-rose-50/80 border-rose-200" : "bg-white border-emerald-100"
                          )}>
                            <span className={cn("text-xs font-semibold", item.rose ? "text-rose-700" : "text-slate-700")}>{item.label}</span>
                            <input
                              type="number"
                              value={feeHeads[item.key]}
                              onChange={(e) => setFeeHeads({ ...feeHeads, [item.key]: Number(e.target.value) })}
                              className={cn(
                                "w-24 h-7 text-right font-mono font-bold text-xs border rounded-md px-2 focus:outline-none tabular-nums",
                                item.rose ? "text-rose-700 border-rose-200 bg-white focus:border-rose-500" : "text-slate-900 border-slate-200 focus:border-emerald-500"
                              )}
                            />
                          </div>
                        ))}
                      </div>

                      <div className="p-3 rounded-xl bg-amber-50/55 border border-amber-200/80">
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-800 mb-2">Payment Mode</h4>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {['UPI', 'Cash', 'Bank Transfer', 'Cheque'].map(mode => (
                            <button
                              key={mode}
                              onClick={() => setPaymentMode(mode)}
                              className={cn(
                                "h-8 rounded-lg text-[11px] font-bold border transition-all flex items-center justify-center gap-1 cursor-pointer",
                                paymentMode === mode
                                  ? "bg-gradient-to-r from-indigo-600 to-blue-600 border-indigo-600 text-white shadow-sm"
                                  : "bg-white border-amber-200 text-slate-700 hover:bg-amber-50"
                              )}
                            >
                              {mode === 'UPI' && <ScanFace className="w-3.5 h-3.5" />}
                              {mode === 'Cash' && <Banknote className="w-3.5 h-3.5" />}
                              {(mode === 'Bank Transfer' || mode === 'Cheque') && <Landmark className="w-3.5 h-3.5" />}
                              <span className="truncate">{mode}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="py-8 flex flex-col items-center text-center space-y-2">
                  <div className="w-14 h-14 bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-2xl flex items-center justify-center shadow-md">
                    <CheckCircle className="w-7 h-7" />
                  </div>
                  <h2 className="text-lg font-black text-slate-900">Payment Recorded</h2>
                  <p className="text-xs text-slate-600 max-w-sm">
                    Collected <strong className="font-mono text-emerald-700">{formatCurrency(totalFee)}</strong> from <strong className="text-slate-900">{selectedStudent?.name}</strong> via {paymentMode}.
                  </p>
                </div>
              )}
            </div>

            <div className="px-4 py-2.5 bg-gradient-to-r from-slate-50 via-indigo-50/40 to-emerald-50/40 border-t border-slate-200 flex items-center justify-between mt-auto">
              {!receiptGenerated ? (
                <>
                  <div>
                    <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Total Payable</p>
                    <p className="text-lg font-black text-slate-900 font-mono tabular-nums leading-tight">{formatCurrency(totalFee)}</p>
                  </div>
                  <button
                    disabled={!selectedStudentId || totalFee <= 0}
                    onClick={handleCollect}
                    className="h-9 px-5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold rounded-xl shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    Confirm Payment
                  </button>
                </>
              ) : (
                <div className="w-full flex gap-2">
                  <button
                    onClick={resetModal}
                    className="flex-1 h-9 bg-white border border-slate-300 text-slate-700 text-xs font-bold rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Done
                  </button>
                  <button
                    onClick={handlePrintReceipt}
                    className="flex-1 h-9 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex justify-center items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" /> Print Receipt
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Transaction Modal */}
      {isEditModalOpen && editTx && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col border border-indigo-200">
            <div className="px-4 py-2.5 bg-gradient-to-r from-slate-950 via-indigo-950 to-purple-950 flex justify-between items-center">
              <h3 className="font-black text-sm text-white">Edit Transaction</h3>
              <button onClick={() => setIsEditModalOpen(false)} className="w-7 h-7 rounded-lg bg-rose-500/90 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 grid grid-cols-2 gap-2.5 max-h-[70vh] overflow-y-auto">
              <div className="col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Student Name</label>
                <input type="text" value={editTx.student || ''} onChange={(e) => handleEditModalChange('student', e.target.value)} className="w-full h-8 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-800 font-semibold focus:outline-none focus:border-indigo-500" />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Class / Section</label>
                <input type="text" value={editTx.class || ''} onChange={(e) => handleEditModalChange('class', e.target.value)} className="w-full h-8 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-800 font-semibold focus:outline-none focus:border-indigo-500" />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Amount (₹)</label>
                <input type="number" value={editTx.amount ?? 0} onChange={(e) => handleEditModalChange('amount', e.target.value)} className="w-full h-8 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-900 font-mono font-bold focus:outline-none focus:border-indigo-500 tabular-nums" />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Fee Head / Type</label>
                <input type="text" value={editTx.type || ''} onChange={(e) => handleEditModalChange('type', e.target.value)} className="w-full h-8 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-800 font-semibold focus:outline-none focus:border-indigo-500" />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Date</label>
                <input type="date" value={editTx.date ? new Date(editTx.date).toISOString().split('T')[0] : ''} onChange={(e) => {
                  if (e.target.value) handleEditModalChange('date', new Date(e.target.value).toISOString());
                }} className="w-full h-8 bg-white border border-slate-300 rounded-lg px-2 text-xs text-slate-800 font-semibold focus:outline-none focus:border-indigo-500" />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Payment Mode</label>
                <select value={editTx.mode || '-'} onChange={(e) => handleEditModalChange('mode', e.target.value)} className="w-full h-8 bg-white border border-slate-300 rounded-lg px-2 text-xs text-slate-800 font-semibold focus:outline-none focus:border-indigo-500">
                  <option value="-">-</option>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Status</label>
                <select value={editTx.status || 'Pending'} onChange={(e) => handleEditModalChange('status', e.target.value)} className="w-full h-8 bg-white border border-slate-300 rounded-lg px-2.5 text-xs text-slate-800 font-bold focus:outline-none focus:border-indigo-500">
                  <option value="Paid">Paid</option>
                  <option value="Pending">Pending</option>
                  <option value="Overdue">Overdue</option>
                </select>
              </div>
            </div>
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 mt-auto">
              <button onClick={() => setIsEditModalOpen(false)} className="h-8 px-4 bg-white border border-slate-300 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-100 cursor-pointer">
                Cancel
              </button>
              <button onClick={saveEditModal} className="h-8 px-4 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-bold rounded-lg shadow-sm cursor-pointer">
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Generate Challan Modal */}
      {isChallanModalOpen && !challansGenerated && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col border border-amber-200">
            <div className="px-4 py-2.5 bg-gradient-to-r from-slate-950 via-indigo-950 to-purple-950 flex justify-between items-center">
              <h3 className="font-black text-sm text-white">Generate Fee Challan</h3>
              <button onClick={resetChallanModal} className="w-7 h-7 rounded-lg bg-rose-500/90 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 flex-1 space-y-3">
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-amber-50 border border-amber-200 rounded-xl">
                <button
                  onClick={() => { setChallanType('individual'); setChallanError(''); }}
                  className={cn(
                    "h-8 text-xs font-bold rounded-lg transition-all cursor-pointer",
                    challanType === 'individual' ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm' : 'text-amber-800 hover:bg-amber-100'
                  )}
                >
                  Individual Student
                </button>
                <button
                  onClick={() => { setChallanType('bulk'); setChallanError(''); }}
                  className={cn(
                    "h-8 text-xs font-bold rounded-lg transition-all cursor-pointer",
                    challanType === 'bulk' ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm' : 'text-amber-800 hover:bg-amber-100'
                  )}
                >
                  Bulk (Class-wise)
                </button>
              </div>

              {challanType === 'individual' ? (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Select Student</label>
                  <select
                    value={challanSelectedStudentId}
                    onChange={(e) => { setChallanSelectedStudentId(e.target.value); setChallanError(''); }}
                    className="w-full h-9 bg-slate-50 border border-slate-300 rounded-lg px-3 text-xs text-slate-800 font-semibold focus:outline-none focus:border-amber-500"
                  >
                    <option value="">-- Choose Student --</option>
                    {students.map(s => (
                      <option key={s.id} value={s.id}>{s.name} ({s.id}) - {s.class}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Select Class</label>
                  <select
                    value={challanSelectedClass}
                    onChange={(e) => { setChallanSelectedClass(e.target.value); setChallanError(''); }}
                    className="w-full h-9 bg-slate-50 border border-slate-300 rounded-lg px-3 text-xs text-slate-800 font-semibold focus:outline-none focus:border-amber-500"
                  >
                    <option value="">-- Choose Class --</option>
                    {uniqueClasses.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              )}

              {challanError && (
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{challanError}</span>
                </div>
              )}
            </div>

            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 mt-auto">
              <button onClick={resetChallanModal} className="h-8 px-4 bg-white border border-slate-300 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-100 cursor-pointer">
                Cancel
              </button>
              <button
                onClick={handleGenerateChallan}
                disabled={(challanType === 'individual' && !challanSelectedStudentId) || (challanType === 'bulk' && !challanSelectedClass)}
                className="h-8 px-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white text-xs font-bold rounded-lg shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                Generate {challanType === 'bulk' ? 'Challans' : 'Challan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isChallanModalOpen && challansGenerated && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 bg-slate-900/60 backdrop-blur-sm print:hidden">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col border border-emerald-200">
            <div className="px-4 py-2.5 bg-gradient-to-r from-slate-950 via-indigo-950 to-purple-950 flex justify-between items-center">
              <h3 className="font-black text-sm text-white">Challans Ready</h3>
              <button onClick={resetChallanModal} className="w-7 h-7 rounded-lg bg-rose-500/90 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 flex-1 flex flex-col items-center justify-center text-center">
              <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-2xl flex items-center justify-center mb-3 shadow-md">
                <CheckCircle className="w-6 h-6" />
              </div>
              <h2 className="text-base font-black text-slate-900 mb-1">Generated Successfully</h2>
              <p className="text-xs text-slate-600">{generatedChallans.length} challan(s) ready for A4 printing.</p>
            </div>
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center gap-2 mt-auto">
              <button
                onClick={resetChallanModal}
                className="flex-1 h-8 bg-white border border-slate-300 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={handlePrintChallans}
                className="flex-1 h-8 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-bold rounded-lg shadow-sm flex justify-center items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Target area for printing challans only */}
      {challansGenerated && (
         <div id="challan-print-zone" className="hidden print:block print:static w-full bg-white text-slate-900 z-[9999]">
           <style>{`
             @media print {
               @page { size: A4 portrait; margin: 0; }
               body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: white; margin: 0; padding: 0; overflow: visible !important; }
               body * { visibility: hidden; }
               #challan-print-zone, #challan-print-zone * { visibility: visible; }
               #challan-print-zone { position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; margin: 0 !important; }
               .page-break { page-break-after: always; break-after: page; }
             }
           `}</style>
           {generatedChallans.map((student, index) => (
             <div 
               key={student.id} 
               className="max-w-[210mm] mx-auto p-8"
               style={{ pageBreakAfter: index !== generatedChallans.length - 1 ? 'always' : 'auto' }}
             >
                <div className="border-2 border-slate-800 rounded-xl overflow-hidden flex flex-col h-[280mm]">
                  {/* We divide challan into 3 parts: Student Copy, School Copy, Bank Copy */}
                  {['Student Copy', 'School Copy', 'Bank Copy'].map((copyType, i) => (
                    <div key={copyType} className={cn("flex-1 p-6 relative", i !== 2 && "border-b-2 border-dashed border-slate-400")}>
                      <div className="flex justify-between items-start mb-4">
                        <div>
                           <h1 className="text-xl font-bold uppercase tracking-wider mb-1">{settings.schoolName || "Bhogamur Jatiya Vidya Niketon"}</h1>
                           <p className="text-xs">{settings.address || "Sector 62, Gurugram, Haryana - 122018"}</p>
                        </div>
                        <div className="text-right">
                           <h2 className="text-lg font-bold uppercase border-2 border-slate-800 px-3 py-1 inline-block">{copyType}</h2>
                        </div>
                      </div>
                      
                      <div className="text-center font-bold uppercase underline decoration-2 underline-offset-4 mb-4 text-sm">
                        Fee Challan - {format(new Date(), 'MMM yyyy')}
                      </div>

                      <div className="flex justify-between text-xs mb-4">
                         <div className="space-y-1">
                            <p><span className="font-semibold">Challan No:</span> CHL-{student.id}-{format(new Date(), 'MMMyy').toUpperCase()}</p>
                            <p><span className="font-semibold">Student Name:</span> {student.name}</p>
                            <p><span className="font-semibold">Admission No:</span> {student.id}</p>
                         </div>
                         <div className="space-y-1 text-right">
                            <p><span className="font-semibold">Date:</span> {format(new Date(), 'dd MMM yyyy')}</p>
                            <p><span className="font-semibold">Class & Sec:</span> {student.class}</p>
                            <p><span className="font-semibold">Due Date:</span> {format(new Date(Date.now() + 10 * 86400000), 'dd MMM yyyy')}</p>
                         </div>
                      </div>

                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="border-y-2 border-slate-800">
                            <th className="text-left py-1 w-3/4">Particulars</th>
                            <th className="text-right py-1">Amount (₹)</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="border-b border-slate-200">
                            <td className="py-1">Tuition Fee</td>
                            <td className="text-right py-1">4,500</td>
                          </tr>
                           <tr className="border-b border-slate-200">
                            <td className="py-1">Library & Transport</td>
                            <td className="text-right py-1">2,000</td>
                          </tr>
                        </tbody>
                        <tfoot>
                           <tr className="font-bold border-t-2 border-slate-800">
                             <td className="py-2 text-right pr-4">Total Amount:</td>
                             <td className="text-right py-2">6,500</td>
                           </tr>
                        </tfoot>
                      </table>

                      <div className="absolute bottom-4 left-6 right-6 flex justify-between text-[10px] mt-auto">
                        <div className="text-center">
                          <p className="mb-4">_____________________</p>
                          <p>Depositor's Sign</p>
                        </div>
                        <div className="text-center">
                          <p className="mb-4">_____________________</p>
                          <p>Cashier's Sign & Seal</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
             </div>
           ))}
         </div>
      )}

      {/* Receipt Modal */}
      {isReceiptModalOpen && selectedReceiptTx && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 bg-slate-900/60 backdrop-blur-sm print:hidden">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col border border-indigo-200">
            <div className="px-4 py-2.5 bg-gradient-to-r from-slate-950 via-indigo-950 to-purple-950 flex justify-between items-center">
              <h3 className="font-black text-sm text-white">Fee Receipt Preview</h3>
              <button onClick={closeReceiptModal} className="w-7 h-7 rounded-lg bg-rose-500/90 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 flex-1 flex flex-col items-center justify-center text-center">
              <div className="w-12 h-12 bg-gradient-to-br from-indigo-500 to-blue-600 text-white rounded-2xl flex items-center justify-center mb-3 shadow-md">
                <FileText className="w-6 h-6" />
              </div>
              <h2 className="text-base font-black text-slate-900 font-mono mb-1">Receipt #{selectedReceiptTx.id}</h2>
              <p className="text-xs text-slate-600">Ready to print two copies (Office &amp; Student) on A4.</p>
            </div>
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center gap-2 mt-auto">
              <button
                onClick={closeReceiptModal}
                className="flex-1 h-8 bg-white border border-slate-300 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => window.print()}
                className="flex-1 h-8 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-bold rounded-lg shadow-sm flex justify-center items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Target area for printing receipt only */}
      {selectedReceiptTx && isReceiptModalOpen && (
         <div id="receipt-print-zone" className="hidden print:block print:static w-full bg-white text-slate-900 z-[9999]">
           <style>{`
             @media print {
               @page { size: A4 portrait; margin: 0; }
               body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: white; margin: 0; padding: 0; overflow: visible !important; }
               body * { visibility: hidden; }
               #receipt-print-zone, #receipt-print-zone * { visibility: visible; }
               #receipt-print-zone { position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; margin: 0 !important; }
             }
           `}</style>
           <div className="max-w-[210mm] mx-auto pt-4 pb-0 px-8 h-[280mm] flex flex-col justify-between">
             {/* 2 copies per page */}
             {['Office Copy', 'Student Copy'].map((copyType, index) => (
                <div key={copyType} className={cn("flex-1 mb-8", index === 0 ? "border-b-2 border-dashed border-slate-400 pb-8" : "pt-2")}>
                  <div className="border border-slate-300 rounded-xl p-6 h-full flex flex-col relative shadow-sm">
                    <div className="absolute top-4 right-4 border border-slate-300 px-3 py-1 rounded bg-slate-50 text-xs font-bold uppercase text-slate-600 tracking-wider">
                      {copyType}
                    </div>
                    
                    {/* Header */}
                    <div className="flex items-center gap-4 mb-6 border-b border-slate-200 pb-4">
                       {settings.logoUrl ? (
                          <img src={settings.logoUrl} alt={settings.schoolName} className="h-16 object-contain" />
                       ) : (
                          <div className="w-16 h-16 bg-indigo-600 rounded-xl flex items-center justify-center text-white font-bold text-2xl shadow-sm">
                            SS
                          </div>
                       )}
                       <div>
                         <h1 className="text-2xl font-black text-slate-800 tracking-tight uppercase">{settings.schoolName || "Bhogamur Jatiya Vidya Niketon"}</h1>
                         <p className="text-sm text-slate-500 font-medium">{settings.address}</p>
                         <p className="text-sm text-slate-500 font-medium">Phone: {settings.phone} | Email: {settings.email}</p>
                       </div>
                    </div>

                    <div className="text-center font-bold text-lg uppercase tracking-widest text-slate-700 mb-6 underline decoration-2 underline-offset-4">
                      Fee Receipt
                    </div>

                    {/* Info Grid */}
                    <div className="grid grid-cols-2 gap-4 mb-6 text-sm">
                      <div>
                         <div className="mb-2"><span className="text-slate-500 w-28 inline-block">Receipt No:</span> <span className="font-bold">{selectedReceiptTx.id}</span></div>
                         <div className="mb-2"><span className="text-slate-500 w-28 inline-block">Student Name:</span> <span className="font-bold">{selectedReceiptTx.student}</span></div>
                         <div className="mb-2"><span className="text-slate-500 w-28 inline-block">Class:</span> <span className="font-bold">{selectedReceiptTx.class}</span></div>
                      </div>
                      <div>
                         <div className="mb-2"><span className="text-slate-500 w-28 inline-block">Date:</span> <span className="font-bold">{format(new Date(selectedReceiptTx.date), 'dd MMM yyyy')}</span></div>
                         <div className="mb-2"><span className="text-slate-500 w-28 inline-block">Payment Mode:</span> <span className="font-bold">{selectedReceiptTx.mode}</span></div>
                         <div className="mb-2"><span className="text-slate-500 w-28 inline-block">Status:</span> <span className="font-bold text-emerald-600 uppercase">{selectedReceiptTx.status}</span></div>
                      </div>
                    </div>

                    {/* Table */}
                    <table className="w-full text-sm mb-6 border-collapse">
                      <thead>
                        <tr className="border-y-2 border-slate-300 bg-slate-50 text-slate-700">
                          <th className="text-left py-2 px-4 font-bold">Fee Particulars</th>
                          <th className="text-right py-2 px-4 font-bold">Amount (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        <tr>
                          <td className="py-3 px-4 font-medium">{selectedReceiptTx.type}</td>
                          <td className="text-right py-3 px-4 font-bold">{selectedReceiptTx.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                        </tr>
                      </tbody>
                      <tfoot>
                         <tr className="border-t-2 border-slate-800 bg-slate-100/50">
                           <td className="py-3 px-4 font-bold text-right uppercase text-slate-600">Total Paid:</td>
                           <td className="text-right py-3 px-4 font-black text-lg text-slate-800">₹{selectedReceiptTx.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                         </tr>
                      </tfoot>
                    </table>

                    {/* Footer / Signatures */}
                    <div className="mt-auto flex justify-between items-end px-4">
                       <div className="text-xs text-slate-500 italic max-w-[50%]">
                         * This is a computer-generated receipt and does not require a physical signature. Returns subject to school fee policy.
                       </div>
                       <div className="text-center">
                         <div className="w-40 border-b border-slate-400 mb-2"></div>
                         <p className="text-xs font-bold text-slate-700 uppercase">Authorized Signatory</p>
                       </div>
                    </div>

                  </div>
                </div>
             ))}
           </div>
         </div>
      )}

      <AnnualFeeCardStudio
        isOpen={isFeeCardStudioOpen}
        onClose={() => setIsFeeCardStudioOpen(false)}
        students={students}
        transactions={transactions}
        settings={settings}
        updateSettings={updateSettings}
      />

    </div>
  );
}
