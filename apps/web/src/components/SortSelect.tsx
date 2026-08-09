import type { SortOption } from "../hooks/useSortOption";

interface SortSelectProps {
  value: SortOption;
  onChange: (value: SortOption) => void;
}

function SortSelect({ value, onChange }: SortSelectProps) {
  return (
    <select
      aria-label="Sort by"
      className="rounded border border-slate-300 bg-white px-2 py-1 text-sm text-ink focus:border-primary focus:outline-none"
      value={value}
      onChange={(event) => onChange(event.target.value as SortOption)}
    >
      <option value="default">Default order</option>
      <option value="title">Title (A–Z)</option>
      <option value="priority">Priority (Urgent → Low)</option>
    </select>
  );
}

export default SortSelect;
