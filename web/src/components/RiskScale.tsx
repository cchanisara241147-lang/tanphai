import type { CSSProperties } from "react";
import { LEVEL_COLORS, LEVEL_NAMES, type Level } from "../types";

export function RiskScale({ level }: { level: number }) {
  return (
    <section className="scale" aria-label="ระดับความเสี่ยง">
      <span className="muted small">ระดับความเสี่ยง</span>
      <ol className="scale-bar">
        {([1, 2, 3, 4] as Level[]).map((n) => (
          <li
            key={n}
            className={n === level ? "on" : undefined}
            aria-current={n === level ? "true" : undefined}
            style={{ "--c": LEVEL_COLORS[n] } as CSSProperties}
          >
            {LEVEL_NAMES[n]}
          </li>
        ))}
      </ol>
    </section>
  );
}
