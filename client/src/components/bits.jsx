import { useId } from "react";
import { Link } from "react-router-dom";
import { Cloud, MapPin, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Sun, Wind } from "lucide-react";
import { BREAKDOWN_LABEL, matchTone } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function Logo({ className, withText = true }) {
  const gid = `ss-logo-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--brand-cyan)" />
            <stop offset="0.55" stopColor="var(--brand-violet)" />
            <stop offset="1" stopColor="var(--brand-pink)" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill={`url(#${gid})`} />
        <path d="M11 9.5 L16 7.5 L21 9.5 L25 13 L22.5 16 L21 15 L21 24.5 L11 24.5 L11 15 L9.5 16 L7 13 Z" fill="#0b0a12" opacity="0.9" />
        <path d="M14 7.9 Q16 11 18 7.9" stroke={`url(#${gid})`} strokeWidth="1.4" fill="none" />
      </svg>
      {withText && <span className="text-[1.05rem]">StyleSync</span>}
    </span>
  );
}

export function MatchRing({ value = 0, size = 56, stroke = 5, label = "match", className }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={cn("relative inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="currentColor" strokeOpacity="0.12" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="currentColor"
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * v) / 100}
          className={cn("transition-[stroke-dashoffset] duration-700", matchTone(v))}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className={cn("font-semibold tabular-nums", size >= 56 ? "text-base" : "text-xs", matchTone(v))}>{v}%</span>
        {label && size >= 56 && <span className="mt-0.5 text-[9px] tracking-wide text-muted-foreground uppercase">{label}</span>}
      </div>
    </div>
  );
}

export function ScoreBars({ breakdown = {}, className, keys }) {
  const entries = (keys || Object.keys(BREAKDOWN_LABEL)).filter((k) => typeof breakdown[k] === "number");
  return (
    <div className={cn("grid gap-2", className)}>
      {entries.map((k) => {
        const v = Math.round(breakdown[k]);
        return (
          <div key={k} className="grid grid-cols-[7.5rem_1fr_2.2rem] items-center gap-2 text-xs">
            <span className="truncate text-muted-foreground">{BREAKDOWN_LABEL[k]}</span>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full transition-[width] duration-700", v >= 75 ? "bg-success" : v >= 55 ? "bg-brand-cyan" : v >= 40 ? "bg-warning" : "bg-destructive")}
                style={{ width: `${Math.max(4, v)}%` }}
              />
            </div>
            <span className="text-right tabular-nums">{v}</span>
          </div>
        );
      })}
    </div>
  );
}

const WEATHER_ICON = {
  clear: Sun,
  sunny: Sun,
  clouds: CloudSun,
  cloudy: Cloud,
  rain: CloudRain,
  drizzle: CloudDrizzle,
  thunderstorm: CloudLightning,
  snow: CloudSnow,
  mist: CloudFog,
  fog: CloudFog,
  haze: CloudFog,
  windy: Wind,
};

export function weatherIcon(condition = "") {
  const c = String(condition).toLowerCase();
  const key = Object.keys(WEATHER_ICON).find((k) => c.includes(k));
  return WEATHER_ICON[key] || CloudSun;
}

export function WeatherBadge({ weather, className, compact = false }) {
  if (!weather) return null;
  if (weather.source === "unset") {
    return (
      <Link to="/profile" className={cn("inline-flex items-center gap-1.5 rounded-full border border-dashed bg-background/60 px-2.5 py-1 text-xs text-muted-foreground backdrop-blur hover:text-foreground", className)}>
        <MapPin className="size-3.5 text-brand-cyan" /> {compact ? "City?" : "Add your city for live weather"}
      </Link>
    );
  }
  const Icon = weatherIcon(weather.condition);
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border bg-background/60 px-2.5 py-1 text-xs backdrop-blur", className)}>
      <Icon className="size-3.5 text-brand-cyan" />
      <span className="font-medium tabular-nums">{Math.round(weather.temp)}°C</span>
      {!compact && <span className="text-muted-foreground capitalize">{weather.description || weather.condition}</span>}
      {!compact && weather.city && <span className="text-muted-foreground">· {weather.city}</span>}
      {weather.source === "demo" && !compact && <span className="text-muted-foreground/70">(demo)</span>}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, children, action, className }) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-12 text-center", className)}>
      {Icon && (
        <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-muted">
          <Icon className="size-6 text-muted-foreground" />
        </div>
      )}
      <h3 className="font-medium">{title}</h3>
      {children && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, description, actions, eyebrow, className }) {
  return (
    <div className={cn("mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-xs font-medium tracking-wider text-brand-cyan uppercase">{eyebrow}</p>}
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Spinner({ className }) {
  return <span className={cn("inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent", className)} aria-label="Loading" />;
}

/** Height and weight over a "measure" model view (the 3D scene shows the matching ruler). */
export function SizeLabel({ cm, kg, className }) {
  return (
    <span className={cn("pointer-events-none absolute top-3 left-3 rounded-full bg-background/85 px-2.5 py-1 text-xs font-medium tabular-nums shadow-sm ring-1 ring-border backdrop-blur", className)}>
      {cm} cm · {kg} kg
    </span>
  );
}

export function Swatch({ name, hex, className }) {
  return <span title={name} className={cn("inline-block size-3.5 rounded-full border border-foreground/15", className)} style={{ background: hex }} />;
}
