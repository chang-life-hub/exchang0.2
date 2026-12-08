import { jsPDF } from 'jspdf';
import type { AuthUserProfile, MembershipPlan, PlanOrder, TreasuryTx } from '../types/crypto';

export type StatementKind = 'deposit' | 'withdrawal' | 'full';
export type StatementPeriodPreset = '1d' | '2d' | '3d' | '7d' | '30d' | 'all' | 'custom';

export interface StatementDateRange {
  preset: StatementPeriodPreset;
  startMs: number | null;
  endMs: number | null;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatAccounting(n: number): string {
  return Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatLedgerDate(ms: number): { dateStr: string; timeStr: string } {
  const d = new Date(ms);
  const dateStr = `${pad2(d.getDate())}-${MONTHS_SHORT[d.getMonth()]}-${d.getFullYear()}`;
  const timeStr = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return { dateStr, timeStr };
}

function formatPeriodDateTime(ms: number): string {
  const d = new Date(ms);
  return `${pad2(d.getDate())}-${MONTHS_FULL[d.getMonth()]}-${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function formatGeneratedHeader(now: Date): string {
  return now.toLocaleString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function toDatetimeLocalValue(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function parseTxTimestampMs(tx: { createdAtIso?: string; createdAt: string }): number {
  if (tx.createdAtIso) {
    const parsedIso = Date.parse(tx.createdAtIso);
    if (Number.isFinite(parsedIso)) return parsedIso;
  }

  const raw = (tx.createdAt || '').trim();
  const todayMatch = /^Today\s+(\d{1,2}):(\d{2})$/i.exec(raw);
  if (todayMatch) {
    const now = new Date();
    const hh = Number(todayMatch[1]);
    const mm = Number(todayMatch[2]);
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0).getTime();
  }

  const isoLikeMatch = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/.exec(raw);
  if (isoLikeMatch) {
    const year = Number(isoLikeMatch[1]);
    const month = Number(isoLikeMatch[2]) - 1;
    const day = Number(isoLikeMatch[3]);
    const hh = Number(isoLikeMatch[4] || '0');
    const mm = Number(isoLikeMatch[5] || '0');
    return new Date(year, month, day, hh, mm, 0, 0).getTime();
  }

  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : Date.now();
}

export function filterTransactionsByRange(
  transactions: TreasuryTx[],
  dateRange?: StatementDateRange
): TreasuryTx[] {
  if (!dateRange || (dateRange.startMs === null && dateRange.endMs === null)) {
    return transactions;
  }
  return transactions.filter((tx) => {
    const ts = parseTxTimestampMs(tx);
    if (dateRange.startMs !== null && ts < dateRange.startMs) return false;
    if (dateRange.endMs !== null && ts > dateRange.endMs) return false;
    return true;
  });
}

function getLedgerMovement(tx: TreasuryTx): {
  debit: number;
  credit: number;
  settledDelta: number;
  voucherCode: string;
} {
  const shortId = tx.id.replace(/[^a-zA-Z0-9-]/g, '').toUpperCase().slice(0, 10);
  if (tx.type === 'Deposit' || tx.type === 'Plan Payout') {
    const settledDelta = tx.status === 'approved' ? tx.usdValue : 0;
    return {
      debit: 0,
      credit: tx.usdValue,
      settledDelta,
      voucherCode: shortId,
    };
  }
  if (tx.type === 'Withdrawal') {
    const settledDelta = tx.status !== 'rejected' ? -tx.usdValue : 0;
    return {
      debit: tx.usdValue,
      credit: 0,
      settledDelta,
      voucherCode: shortId,
    };
  }
  // Plan Purchase
  const deductedFromBalance =
    tx.destination.toLowerCase().includes('usdt balance') || tx.status === 'approved';
  return {
    debit: tx.usdValue,
    credit: 0,
    settledDelta: deductedFromBalance && tx.status !== 'rejected' ? -tx.usdValue : 0,
    voucherCode: shortId,
  };
}

export function downloadAccountStatementPdf(params: {
  kind: StatementKind;
  user: AuthUserProfile;
  activePlan: MembershipPlan;
  orders: PlanOrder[];
  transactions: TreasuryTx[];
  dateRange?: StatementDateRange;
}) {
  const { kind, user, activePlan, orders, transactions, dateRange } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 595.28
  const pageHeight = doc.internal.pageSize.getHeight(); // 841.89
  const margin = 36;
  const rightEdge = pageWidth - margin;
  const now = new Date();

  const startMs = dateRange?.startMs ?? null;
  const endMs = dateRange?.endMs ?? null;

  // Sort ALL user transactions chronologically to compute true Opening Balance at startMs
  const allSortedAsc = [...transactions].sort((a, b) => parseTxTimestampMs(a) - parseTxTimestampMs(b));
  const netDeltaFromStartOnward = allSortedAsc.reduce((sum, tx) => {
    const ts = parseTxTimestampMs(tx);
    if (startMs !== null && ts < startMs) return sum;
    return sum + getLedgerMovement(tx).settledDelta;
  }, 0);

  const openingBalanceUsd = user.usdtBalance - netDeltaFromStartOnward;

  const categoryFilter = (tx: TreasuryTx) =>
    kind === 'deposit'
      ? tx.type === 'Deposit' || tx.type === 'Plan Purchase'
      : kind === 'withdrawal'
      ? tx.type === 'Withdrawal'
      : true;

  const periodTxsAsc = filterTransactionsByRange(allSortedAsc, dateRange).filter(categoryFilter);

  const activePlanCapital = orders
    .filter((o) => o.status === 'active')
    .reduce((sum, o) => sum + o.amountUsd, 0);

  const ledgerSubtitle =
    kind === 'deposit'
      ? 'DEPOSIT DETAILS LEDGER'
      : kind === 'withdrawal'
      ? 'WITHDRAWAL DETAILS LEDGER'
      : 'CUSTOMER DETAIL LEDGER';

  const periodLabel =
    startMs !== null || endMs !== null
      ? `From: ${startMs !== null ? formatPeriodDateTime(startMs) : 'Account Opening'}   To: ${
          endMs !== null ? formatPeriodDateTime(endMs) : formatPeriodDateTime(now.getTime())
        }`
      : 'Period: All Recorded History';

  // Column x-coordinates matching crisp Customer Detail Ledger layout
  const colDateX = margin + 4;
  const colVoucherX = margin + 84;
  const colDescX = margin + 150;
  const descMaxWidth = 148;
  const colAssetRightX = margin + 354;
  const colDebitRightX = margin + 414;
  const colCreditRightX = margin + 472;
  const colBalRightX = rightEdge - 4;

  const drawTopHeader = (isContinuation: boolean) => {
    doc.setTextColor(35, 38, 44);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(formatGeneratedHeader(now), margin, 36);

    if (!isContinuation) {
      // Centered formal entity + ledger title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15.5);
      doc.setTextColor(18, 20, 24);
      doc.text('CRYPTOHUB EXCHANGE', pageWidth / 2, 68, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.setTextColor(40, 44, 52);
      doc.text(ledgerSubtitle, pageWidth / 2, 86, { align: 'center' });

      // Right-aligned From / To period line
      doc.setFontSize(8.5);
      doc.setTextColor(45, 50, 58);
      doc.text(periodLabel, rightEdge, 114, { align: 'right' });

      // Account Name + Opening Balance Summary Bar
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(18, 20, 24);
      doc.text(`ACCOUNT NAME: ${user.name.toUpperCase()} (${user.uid})`, margin, 134);

      const openingTag = openingBalanceUsd >= 0 ? 'CR' : 'DR';
      doc.text(
        `OPENING BAL: ${formatAccounting(openingBalanceUsd)} ${openingTag}`,
        rightEdge,
        134,
        { align: 'right' }
      );

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(90, 98, 110);
      doc.text(
        `EMAIL: ${user.email}  ·  PLAN: ${activePlan.name.toUpperCase()}  ·  KYC: ${user.kycStatus.toUpperCase()}`,
        margin,
        148
      );
      doc.text(
        `AVAILABLE USDT: ${formatAccounting(user.usdtBalance)}  ·  ACTIVE PLAN: ${formatAccounting(activePlanCapital)}`,
        rightEdge,
        148,
        { align: 'right' }
      );

      return 160;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(18, 20, 24);
    doc.text(
      `CRYPTOHUB EXCHANGE — ${ledgerSubtitle} (${user.name.toUpperCase()} · ${user.uid})`,
      margin,
      58
    );
    return 72;
  };

  const drawTableColumnHeader = (startY: number): number => {
    doc.setDrawColor(60, 65, 74);
    doc.setLineWidth(0.9);
    doc.line(margin, startY, rightEdge, startY);

    const textY = startY + 14;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(22, 24, 28);
    doc.text('DATE', colDateX, textY);
    doc.text('V.NO', colVoucherX, textY);
    doc.text('DESCRIPTION', colDescX, textY);
    doc.text('ASSET QTY', colAssetRightX, textY, { align: 'right' });
    doc.text('DEBIT', colDebitRightX, textY, { align: 'right' });
    doc.text('CREDIT', colCreditRightX, textY, { align: 'right' });
    doc.text('BALANCE', colBalRightX, textY, { align: 'right' });

    const bottomY = startY + 20;
    doc.line(margin, bottomY, rightEdge, bottomY);
    return bottomY + 14;
  };

  let y = drawTopHeader(false);
  y = drawTableColumnHeader(y);

  let runningBal = openingBalanceUsd;
  let totalDebit = 0;
  let totalCredit = 0;

  if (periodTxsAsc.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 108, 120);
    doc.text(
      'No ledger entries found for the selected date and time period.',
      colDateX,
      y + 8
    );
    y += 30;
  } else {
    periodTxsAsc.forEach((tx) => {
      const ts = parseTxTimestampMs(tx);
      const { dateStr, timeStr } = formatLedgerDate(ts);
      const mv = getLedgerMovement(tx);

      totalDebit += mv.debit;
      totalCredit += mv.credit;
      runningBal += mv.settledDelta;

      const statusTag = tx.status.toUpperCase();
      const destClean = tx.destination.length > 42 ? `${tx.destination.slice(0, 39)}...` : tx.destination;
      const descText = `${tx.type} (${tx.asset}) [${statusTag}] — ${destClean}`;
      const descLines = doc.splitTextToSize(descText, descMaxWidth) as string[];
      const rowHeight = Math.max(26, descLines.length * 10.5 + 12);

      if (y + rowHeight > pageHeight - 90) {
        doc.addPage();
        const contY = drawTopHeader(true);
        y = drawTableColumnHeader(contY);
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.1);
      doc.setTextColor(25, 28, 33);

      doc.text(dateStr, colDateX, y);
      doc.setFontSize(7.2);
      doc.setTextColor(105, 112, 124);
      doc.text(timeStr, colDateX, y + 10);

      doc.setFontSize(8);
      doc.setTextColor(25, 28, 33);
      doc.text(mv.voucherCode, colVoucherX, y);

      doc.setFontSize(7.9);
      doc.text(descLines, colDescX, y);

      doc.setFontSize(8.1);
      doc.text(`${tx.amount.toLocaleString('en-US', { maximumFractionDigits: 6 })} ${tx.asset}`, colAssetRightX, y, {
        align: 'right',
      });
      doc.text(mv.debit > 0 ? formatAccounting(mv.debit) : '0.00', colDebitRightX, y, {
        align: 'right',
      });
      doc.text(mv.credit > 0 ? formatAccounting(mv.credit) : '0.00', colCreditRightX, y, {
        align: 'right',
      });

      const balTag = runningBal >= 0 ? 'CR' : 'DR';
      doc.setFont('helvetica', 'bold');
      doc.text(`${formatAccounting(runningBal)} ${balTag}`, colBalRightX, y, { align: 'right' });

      y += rowHeight - 5;
      doc.setDrawColor(218, 222, 228);
      doc.setLineWidth(0.5);
      doc.line(margin, y, rightEdge, y);
      y += 12;
    });
  }

  // Totals Summary Row
  if (y + 52 > pageHeight - 50) {
    doc.addPage();
    const contY = drawTopHeader(true);
    y = drawTableColumnHeader(contY);
  }

  doc.setDrawColor(45, 50, 58);
  doc.setLineWidth(0.9);
  doc.line(margin, y - 4, rightEdge, y - 4);

  const totalsY = y + 12;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(18, 20, 24);
  doc.text('PERIOD TOTALS', colDescX, totalsY);
  doc.text(formatAccounting(totalDebit), colDebitRightX, totalsY, { align: 'right' });
  doc.text(formatAccounting(totalCredit), colCreditRightX, totalsY, { align: 'right' });
  const closingTag = runningBal >= 0 ? 'CR' : 'DR';
  doc.text(`${formatAccounting(runningBal)} ${closingTag}`, colBalRightX, totalsY, {
    align: 'right',
  });

  doc.setLineWidth(0.6);
  doc.line(margin, totalsY + 8, rightEdge, totalsY + 8);
  doc.line(margin, totalsY + 10.5, rightEdge, totalsY + 10.5);

  // Subtle Compliance Note at bottom of last page
  const noteY = Math.min(pageHeight - 30, Math.max(totalsY + 34, pageHeight - 40));
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(110, 118, 130);
  doc.text(
    `Generated for ${user.name} (${user.uid}) · Strictly Crypto Deposits & Withdrawals · Manual Compliance SLA: Max 24 Hours.`,
    margin,
    noteY
  );

  // Stamp exact Page X of Y across all pages (matching reference top-right header)
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(45, 50, 58);
    doc.text(`Page ${p} of ${totalPages}`, rightEdge, 36, { align: 'right' });
  }

  const safeSlug =
    user.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'client';
  const fileSuffix =
    kind === 'deposit'
      ? 'Deposit-Ledger'
      : kind === 'withdrawal'
      ? 'Withdrawal-Ledger'
      : 'Customer-Detail-Ledger';
  doc.save(`CryptoHub-${fileSuffix}-${user.uid}-${safeSlug}.pdf`);
}
