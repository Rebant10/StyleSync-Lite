import { Link } from "react-router-dom";
import { ModelImage } from "@/components/model3d/ModelView";
import { Logo } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { SAMPLE_PEOPLE } from "@/lib/samples";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-6 text-center">
      <Logo />
      <div className="stage-glow h-64 w-40">
        <ModelImage profile={SAMPLE_PEOPLE.male} outfit={{}} alt="StyleSync model" />
      </div>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Nothing to wear here</h1>
        <p className="mt-1 text-sm text-muted-foreground">This page doesn't exist — even our model is under-dressed for it.</p>
      </div>
      <Button asChild>
        <Link to="/">Back to StyleSync</Link>
      </Button>
    </div>
  );
}
