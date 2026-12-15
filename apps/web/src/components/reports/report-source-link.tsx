import { sourceUrlLabel } from '@/lib/data-reports';

// A reporter's source link: opens in a new tab, never passes the referrer or ranking, and
// shows the address without its scheme.
export function ReportSourceLink({ url }: { url: string }) {
  return (
    <a
      data-testid="report-source-link"
      href={url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="block truncate text-[13px] text-accent-700 underline underline-offset-2 hover:text-accent"
    >
      {sourceUrlLabel(url)}
    </a>
  );
}
