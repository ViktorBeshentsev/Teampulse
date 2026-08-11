import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { getAnalyticsExportUrl } from "../../api/analytics";

interface ExportDropdownProps {
  workspaceId: string;
}

// Plain <a href> navigation, not a fetch — same-origin GET carries the auth
// cookie automatically, and the server's Content-Disposition: attachment
// header triggers the browser's native download, no Blob/URL.createObjectURL
// handling needed.
function ExportDropdown({ workspaceId }: ExportDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-1 rounded bg-primary px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-dark"
      >
        Export
        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {isOpen && (
        <div className="absolute right-0 z-10 mt-1 flex w-36 flex-col rounded-lg border border-slate-200 bg-white py-1 shadow-md">
          <a
            href={getAnalyticsExportUrl(workspaceId, "xlsx")}
            className="px-3 py-1.5 text-sm text-ink hover:bg-slate-50"
            onClick={() => setIsOpen(false)}
          >
            Export as Excel
          </a>
          <a
            href={getAnalyticsExportUrl(workspaceId, "pdf")}
            className="px-3 py-1.5 text-sm text-ink hover:bg-slate-50"
            onClick={() => setIsOpen(false)}
          >
            Export as PDF
          </a>
        </div>
      )}
    </div>
  );
}

export default ExportDropdown;
