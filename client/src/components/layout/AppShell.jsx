import { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Download, LogOut, Menu, Moon, Plus, Sun } from "lucide-react";
import { myModelOpts } from "@/components/GroomingLengths";
import { ModelImage } from "@/components/model3d/ModelView";
import { Logo } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAuth } from "@/context/auth";
import { useTheme } from "@/context/theme";
import { NAV } from "@/lib/constants";
import { firstName } from "@/lib/format";
import { useInstallPrompt } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

function ModelHead({ user, className }) {
  return (
    <span className={cn("block overflow-hidden rounded-full bg-muted ring-1 ring-border", className)}>
      <ModelImage kind="head" size={[96, 96]} profile={user} outfit={{}} opts={myModelOpts(user)} alt="My Model" />
    </span>
  );
}

function NavItem({ item, onNavigate }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
          isActive ? "bg-primary/12 font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={cn("size-4", isActive && "text-primary")} />
          {item.label}
        </>
      )}
    </NavLink>
  );
}

function InstallButton({ className }) {
  const { installed, canPrompt, ios, prompt } = useInstallPrompt();
  if (installed) return null;
  const onClick = async () => {
    if (canPrompt) {
      const ok = await prompt();
      if (ok) toast.success("StyleSync is installed — find it on your home screen.");
      return;
    }
    toast.info(
      ios ? "On iPhone: tap Share, then “Add to Home Screen”." : "Open your browser menu and choose “Install app” or “Add to Home screen”.",
    );
  };
  return (
    <Button variant="outline" size="sm" onClick={onClick} className={className}>
      <Download /> Install app
    </Button>
  );
}

export function AppShell() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const [more, setMore] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const mobileNav = NAV.filter((n) => n.mobile);
  const moreActive = !mobileNav.some((n) => pathname.startsWith(n.to));

  const signOut = async () => {
    await logout();
    navigate("/", { replace: true });
  };

  return (
    <div className="min-h-dvh bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-sidebar/60 backdrop-blur lg:flex">
        <div className="flex h-16 items-center px-5">
          <Link to="/dashboard">
            <Logo />
          </Link>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
          {NAV.map((item) => (
            <NavItem key={item.to} item={item} />
          ))}
        </nav>
        <div className="space-y-3 border-t p-3">
          <Button asChild className="w-full bg-brand text-[#0b0a12] hover:opacity-90">
            <Link to="/add">
              <Plus /> Add to wardrobe
            </Link>
          </Button>
          <div className="flex items-center gap-2">
            <Link to="/profile" className="flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1.5 hover:bg-muted">
              <ModelHead user={user} className="size-9" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{firstName(user?.name)}</span>
                <span className="block truncate text-xs text-muted-foreground">{user?.homeCity}</span>
              </span>
            </Link>
            <Button variant="ghost" size="icon-sm" onClick={toggle} aria-label="Toggle theme">
              {theme === "dark" ? <Sun /> : <Moon />}
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={signOut} aria-label="Sign out">
              <LogOut />
            </Button>
          </div>
          <InstallButton className="w-full" />
        </div>
      </aside>

      <header className="glass sticky top-0 z-30 flex h-14 items-center gap-2 border-b px-4 lg:hidden">
        <Link to="/dashboard" className="mr-auto">
          <Logo />
        </Link>
        <Button variant="ghost" size="icon" onClick={toggle} aria-label="Toggle theme">
          {theme === "dark" ? <Sun /> : <Moon />}
        </Button>
        <Link to="/profile" aria-label="My Model and profile">
          <ModelHead user={user} className="size-8" />
        </Link>
      </header>

      <main className="lg:pl-64">
        <div className="mx-auto w-full max-w-6xl px-4 pt-5 pb-28 sm:px-6 lg:pt-8 lg:pb-12">
          <Outlet />
        </div>
      </main>

      <nav className="glass pb-safe fixed inset-x-0 bottom-0 z-30 border-t lg:hidden" aria-label="Primary">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {mobileNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => cn("flex flex-col items-center gap-1 py-2.5 text-[11px]", isActive ? "text-primary" : "text-muted-foreground")}
              >
                <Icon className="size-5" />
                {item.label.replace("AI ", "")}
              </NavLink>
            );
          })}
          <button type="button" onClick={() => setMore(true)} className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px]", moreActive ? "text-primary" : "text-muted-foreground")}>
            <Menu className="size-5" />
            More
          </button>
        </div>
      </nav>

      <Sheet open={more} onOpenChange={setMore}>
        <SheetContent side="bottom" className="rounded-t-2xl pb-8">
          <SheetHeader>
            <SheetTitle>More from StyleSync</SheetTitle>
            <SheetDescription>Grooming, planning, insights and your model.</SheetDescription>
          </SheetHeader>
          <div className="grid grid-cols-2 gap-1 px-4">
            {NAV.filter((n) => !n.mobile).map((item) => (
              <NavItem key={item.to} item={item} onNavigate={() => setMore(false)} />
            ))}
            <Link to="/add" onClick={() => setMore(false)} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted">
              <Plus className="size-4" /> Add to wardrobe
            </Link>
          </div>
          <div className="flex gap-2 px-4">
            <InstallButton className="flex-1" />
            <Button variant="ghost" size="sm" onClick={signOut} className="flex-1">
              <LogOut /> Sign out
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
