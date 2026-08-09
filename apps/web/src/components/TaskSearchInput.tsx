import { Search } from "lucide-react";

interface TaskSearchInputProps {
  value: string;
  onChange: (value: string) => void;
}

function TaskSearchInput({ value, onChange }: TaskSearchInputProps) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input
        type="text"
        aria-label="Search tasks"
        placeholder="Search tasks…"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-full border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-sm text-ink focus:border-primary focus:outline-none"
      />
    </div>
  );
}

export default TaskSearchInput;
