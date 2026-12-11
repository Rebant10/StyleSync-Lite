import { lazy, Suspense, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Loader2, Rotate3d, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/avatar/Avatar";

const Model3D = lazy(() => import("./Model3D"));

let glOk = null;
export function webglAvailable() {
  if (glOk !== null) return glOk;
  try {
    const c = document.createElement("canvas");
    glOk = Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    glOk = false;
  }
  return glOk;
}

// Only one card at a time turns into a live 3D view; the rest stay as rendered images.
let liveId = null;
const subs = new Set();
const liveStore = {
  get: () => liveId,
  set: (id) => {
    liveId = id;
    subs.forEach((f) => f());
  },
  subscribe: (f) => {
    subs.add(f);
    return () => subs.delete(f);
  },
};

function useInView(ref, margin = "200px") {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen || !ref.current) return;
    if (typeof IntersectionObserver === "undefined") return setSeen(true);
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setSeen(true), { rootMargin: margin });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ref, seen, margin]);
  return seen;
}

const SIZES = { full: [300, 560], bust: [360, 400], head: [160, 160] };

/** A rendered still of the 3D model (used in lists, thumbnails and the header). */
export function ModelImage({ profile, outfit, kind = "full", ghost = false, opts, className, alt, size, azimuth, imgClassName }) {
  const ref = useRef(null);
  const inView = useInView(ref);
  const [state, setState] = useState({ url: null, failed: false, key: null });
  const [w, h] = size || SIZES[ghost ? "bust" : kind] || SIZES.full;
  useEffect(() => {
    if (!inView) return;
    if (!webglAvailable()) {
      setState({ url: null, failed: true });
      return;
    }
    let alive = true;
    import("./snapshot")
      .then(({ snapshot }) => snapshot({ profile, outfit, kind, width: w, height: h, ghost, opts, azimuth }))
      .then((url) => alive && setState({ url, failed: false }))
      .catch((e) => {
        console.error(e);
        if (alive) setState({ url: null, failed: true });
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, JSON.stringify([profile?.gender, profile?.avatar, profile?.grooming?.faceShape, profile?.grooming?.hairType, opts, kind, w, h, ghost, azimuth]), outfit]);

  if (state.failed) {
    return (
      <div ref={ref} className={cn("relative h-full w-full", className)}>
        <Avatar profile={profile} outfit={outfit} ghost={ghost} viewBox={kind === "head" ? "62 22 76 76" : undefined} title={alt} />
      </div>
    );
  }
  return (
    <div ref={ref} className={cn("relative flex h-full w-full items-center justify-center", className)}>
      {state.url ? (
        <img src={state.url} alt={alt || "Your 3D model wearing this outfit"} draggable={false} className={cn("h-full w-full object-contain animate-in fade-in duration-300", imgClassName)} />
      ) : (
        <div className="flex h-full w-full items-center justify-center" aria-label="Rendering your model">
          <div className={cn("rounded-full bg-muted/60 animate-pulse", kind === "head" ? "size-2/3" : "h-5/6 w-1/3")} />
        </div>
      )}
    </div>
  );
}

/**
 * The model as an image that becomes a live, 360°-rotatable 3D view on tap. With `live` it starts live
 * (use for the one main model on a page).
 */
export function ModelView({ profile, outfit, opts, kind = "full", live = false, autoRotate = false, className, alt, hint = true, ghost = false, azimuth }) {
  const id = useId();
  const current = useSyncExternalStore(liveStore.subscribe, liveStore.get, liveStore.get);
  const active = live || current === id;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => () => liveStore.get() === id && liveStore.set(null), [id]);
  useEffect(() => {
    if (!active) setReady(false);
  }, [active]);
  const canGL = typeof window !== "undefined" && webglAvailable();

  if (!canGL || failed) {
    return (
      <div className={cn("relative h-full w-full", className)}>
        <Avatar profile={profile} outfit={outfit} ghost={ghost} title={alt} />
      </div>
    );
  }
  return (
    <div className={cn("group/model relative h-full w-full", className)}>
      {(!active || !ready) && (
        <ModelImage profile={profile} outfit={outfit} kind={kind} opts={opts} alt={alt} ghost={ghost} azimuth={azimuth} className="absolute inset-0" />
      )}
      {active && (
        <Suspense fallback={null}>
          <Model3D
            profile={profile}
            outfit={outfit}
            opts={opts}
            kind={kind}
            autoRotate={autoRotate}
            azimuth={azimuth}
            className={cn("absolute inset-0 transition-opacity duration-300", ready ? "opacity-100" : "opacity-0")}
            onReady={() => setReady(true)}
            onError={() => setFailed(true)}
          />
        </Suspense>
      )}
      {active && !ready && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-background/80 px-2.5 py-1 text-xs text-muted-foreground shadow-sm backdrop-blur">
            <Loader2 className="size-3 animate-spin" /> Loading 3D
          </span>
        </div>
      )}
      {hint && !live && !active && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            liveStore.set(id);
          }}
          className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-background/85 px-2 py-1 text-[11px] font-medium shadow-sm ring-1 ring-border backdrop-blur transition hover:bg-background"
          aria-label="Rotate this model in 3D"
        >
          <Rotate3d className="size-3.5" /> 360°
        </button>
      )}
      {!live && active && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            liveStore.set(null);
          }}
          className="absolute top-2 right-2 inline-flex size-7 items-center justify-center rounded-full bg-background/85 shadow-sm ring-1 ring-border backdrop-blur"
          aria-label="Close 3D view"
        >
          <X className="size-3.5" />
        </button>
      )}
      {(live || active) && ready && hint && (
        <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center opacity-0 transition-opacity group-hover/model:opacity-100">
          <span className="rounded-full bg-background/75 px-2 py-0.5 text-[11px] text-muted-foreground backdrop-blur">Drag to rotate · scroll or pinch to zoom</span>
        </div>
      )}
    </div>
  );
}
