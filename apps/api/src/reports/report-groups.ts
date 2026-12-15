import type {
  AdminDataReport,
  AdminDataReportCoin,
  AdminDataReportGroup,
  DataReportCategory,
  DataReportCoinRef,
  DataReportStatus,
  DataReportValueSource,
} from '@coin-collector/shared';

/** The coin as the admin report select reads it (includes columns that never reach a response). */
export interface AdminReportCoinRow
  extends DataReportCoinRef,
    Omit<DataReportValueSource, 'year' | 'mintMark' | 'variety'> {
  obverseImageUrl: string | null;
  reverseImageUrl: string | null;
  combinedImageUrl: string | null;
  submittedByUserId: string | null;
}

/** One report row as the admin report select reads it. */
export interface AdminReportRow {
  id: string;
  category: DataReportCategory;
  suggestedValue: string | null;
  shownValue: string | null;
  sourceUrl: string | null;
  note: string | null;
  status: DataReportStatus;
  reply: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
  user: { email: string };
  coin: AdminReportCoinRow;
}

/**
 * Builds the response coin explicitly, field by field: photo booleans instead of image URLs, and
 * userSubmitted instead of who submitted it. Never spreads the row, so nothing else can leak.
 */
export function toAdminDataReportCoin(row: AdminReportCoinRow): AdminDataReportCoin {
  return {
    id: row.id,
    country: row.country,
    denomination: row.denomination,
    year: row.year,
    mintMark: row.mintMark,
    variety: row.variety,
    name: row.name,
    mintage: row.mintage,
    isKeyDate: row.isKeyDate,
    diameterMm: row.diameterMm,
    weightG: row.weightG,
    thicknessMm: row.thicknessMm,
    material: row.material,
    photos: {
      obverse: row.obverseImageUrl !== null,
      reverse: row.reverseImageUrl !== null,
      combined: row.combinedImageUrl !== null,
    },
    userSubmitted: row.submittedByUserId !== null,
  };
}

/** The report fields plus the reporter's email, without the user and coin relations. */
export function toAdminDataReport(row: AdminReportRow): AdminDataReport {
  return {
    id: row.id,
    category: row.category,
    suggestedValue: row.suggestedValue,
    shownValue: row.shownValue,
    sourceUrl: row.sourceUrl,
    note: row.note,
    status: row.status,
    reply: row.reply,
    createdAt: row.createdAt,
    resolvedAt: row.resolvedAt,
    reporterEmail: row.user.email,
  };
}

/**
 * Groups rows (already oldest first) by coin id. Reports inside a group keep the input order;
 * groups are sorted by their first report's createdAt ascending, then coin id ascending (R22).
 */
export function groupReportsByCoin(rows: AdminReportRow[]): AdminDataReportGroup[] {
  const groups = new Map<string, { first: Date; group: AdminDataReportGroup }>();
  for (const row of rows) {
    const existing = groups.get(row.coin.id);
    if (existing) {
      existing.group.reports.push(toAdminDataReport(row));
    } else {
      groups.set(row.coin.id, {
        first: row.createdAt,
        group: { coin: toAdminDataReportCoin(row.coin), reports: [toAdminDataReport(row)] },
      });
    }
  }
  return [...groups.values()]
    .sort((a, b) => {
      const byTime = a.first.getTime() - b.first.getTime();
      if (byTime !== 0) return byTime;
      return a.group.coin.id < b.group.coin.id ? -1 : a.group.coin.id > b.group.coin.id ? 1 : 0;
    })
    .map((entry) => entry.group);
}
