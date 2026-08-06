import { STORY_POINT_VALUES } from "@teampulse/shared";
import type { StoryPoints } from "@teampulse/shared";

interface StoryPointsPickerProps {
  value?: StoryPoints;
  onChange: (value: StoryPoints | undefined) => void;
}

const PILL_BASE_CLASSES = "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors";

function StoryPointsPicker({ value, onChange }: StoryPointsPickerProps) {
  return (
    <div role="group" aria-label="Story points" className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        aria-pressed={value === undefined}
        onClick={() => onChange(undefined)}
        className={`${PILL_BASE_CLASSES} ${
          value === undefined
            ? "border-ink bg-ink text-white"
            : "border-slate-300 bg-white text-slate-500 hover:border-slate-400"
        }`}
      >
        None
      </button>
      {STORY_POINT_VALUES.map((points) => (
        <button
          key={points}
          type="button"
          aria-pressed={value === points}
          onClick={() => onChange(points)}
          className={`${PILL_BASE_CLASSES} ${
            value === points
              ? "border-primary bg-primary text-white"
              : "border-slate-300 bg-white text-slate-500 hover:border-slate-400"
          }`}
        >
          {points}
        </button>
      ))}
    </div>
  );
}

export default StoryPointsPicker;
