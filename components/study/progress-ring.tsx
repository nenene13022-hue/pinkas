"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export function ProgressRing({
  value,
  size = 76,
  stroke = 7,
  className,
  caption,
  tone = "default",
}: {
  value: number | null;
  size?: number;
  stroke?: number;
  className?: string;
  caption?: string;
  tone?: "default" | "onPrimary";
}) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(value ?? 0));
    return () => cancelAnimationFrame(frame);
  }, [value]);

  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - shown / 100);

  return (
    <div
      className={cn("relative grid place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          className={tone === "onPrimary" ? "text-white/30" : "text-muted"}
          stroke="currentColor"
          strokeWidth={stroke}
        />
        {value !== null ? (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            className={
              tone === "onPrimary"
                ? "text-gold transition-[stroke-dashoffset] duration-700 ease-out"
                : "text-primary transition-[stroke-dashoffset] duration-700 ease-out"
            }
            stroke="currentColor"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        ) : null}
      </svg>
      <div className="absolute text-center">
        <div className="text-sm font-bold tabular-nums leading-none">
          {value === null ? "—" : `${Math.round(value)}%`}
        </div>
        {caption ? (
          <div className={cn("mt-1 text-[11px]", tone === "onPrimary" ? "font-bold text-primary-foreground" : "text-muted-foreground")}>
            {caption}
          </div>
        ) : null}
      </div>
    </div>
  );
}
