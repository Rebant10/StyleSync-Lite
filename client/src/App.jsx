import { lazy, Suspense } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { Logo, Spinner } from "@/components/bits";
import { useAuth } from "@/context/auth";
import { WardrobeProvider } from "@/context/wardrobe";
import { apiOrigin, isNativeApp } from "@/lib/api";

const Landing = lazy(() => import("@/pages/Landing"));
const Auth = lazy(() => import("@/pages/Auth"));
const Onboarding = lazy(() => import("@/pages/Onboarding"));
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const Wardrobe = lazy(() => import("@/pages/Wardrobe"));
const AddItems = lazy(() => import("@/pages/AddItems"));
const Stylist = lazy(() => import("@/pages/Stylist"));
const TryOn = lazy(() => import("@/pages/TryOn"));
const Grooming = lazy(() => import("@/pages/Grooming"));
const Planner = lazy(() => import("@/pages/Planner"));
const Looks = lazy(() => import("@/pages/Looks"));
const Insights = lazy(() => import("@/pages/Insights"));
const Profile = lazy(() => import("@/pages/Profile"));
const SharedLook = lazy(() => import("@/pages/SharedLook"));
const NotFound = lazy(() => import("@/pages/NotFound"));
const ModelLab = lazy(() => import("@/pages/ModelLab"));
const Connect = lazy(() => import("@/pages/Connect"));

function Splash() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background">
      <Logo className="animate-pulse" />
      <Spinner className="text-muted-foreground" />
    </div>
  );
}

function PageFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <Spinner className="size-5 text-muted-foreground" />
    </div>
  );
}

function RequireAuth({ allowUnboarded = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Splash />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (!user.onboarded && !allowUnboarded) return <Navigate to="/welcome" replace />;
  return (
    <WardrobeProvider>
      <Outlet />
    </WardrobeProvider>
  );
}

function PublicOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  if (user) return <Navigate to={user.onboarded ? "/dashboard" : "/welcome"} replace />;
  return children;
}

export default function App() {
  const location = useLocation();
  if (isNativeApp() && !apiOrigin() && location.pathname !== "/connect") return <Navigate to="/connect" replace />;
  return (
    <Suspense fallback={<Splash />}>
      <Routes>
        <Route path="/connect" element={<Connect />} />
        <Route path="/" element={<PublicOnly><Landing /></PublicOnly>} />
        <Route path="/login" element={<PublicOnly><Auth mode="login" /></PublicOnly>} />
        <Route path="/signup" element={<PublicOnly><Auth mode="signup" /></PublicOnly>} />
        <Route path="/look/:shareId" element={<SharedLook />} />
        <Route path="/lab/model" element={<ModelLab />} />
        <Route element={<RequireAuth allowUnboarded />}>
          <Route path="/welcome" element={<Onboarding />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route element={<AppShell />}>
            <Route
              element={
                <Suspense fallback={<PageFallback />}>
                  <Outlet />
                </Suspense>
              }
            >
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/wardrobe" element={<Wardrobe />} />
              <Route path="/add" element={<AddItems />} />
              <Route path="/stylist" element={<Stylist />} />
              <Route path="/try-on" element={<TryOn />} />
              <Route path="/grooming" element={<Grooming />} />
              <Route path="/planner" element={<Planner />} />
              <Route path="/looks" element={<Looks />} />
              <Route path="/insights" element={<Insights />} />
              <Route path="/profile" element={<Profile />} />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
