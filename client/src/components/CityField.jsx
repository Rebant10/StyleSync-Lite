import { useEffect, useId, useState } from "react";
import { LocateFixed } from "lucide-react";
import { toast } from "sonner";
import { Spinner } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { detectCity } from "@/lib/location";

export function CityField({ id, value, onChange, autoDetect = false }) {
  const listId = useId();
  const [cities, setCities] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get("/cities").then(setCities).catch(() => {});
  }, []);

  useEffect(() => {
    if (!autoDetect || value) return;
    let alive = true;
    detectCity()
      .then((c) => alive && onChange(c))
      .catch(() => {});
    return () => {
      alive = false;
    };
    // Only on first mount, so a city the user is typing is never overwritten.
  }, []);

  const locate = async () => {
    setBusy(true);
    try {
      onChange(await detectCity({ precise: true }));
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex gap-2">
      <Input id={id} list={listId} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Your city" autoComplete="address-level2" />
      <datalist id={listId}>
        {cities.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <Button type="button" variant="outline" size="icon" onClick={locate} disabled={busy} aria-label="Use my location" title="Use my location">
        {busy ? <Spinner /> : <LocateFixed />}
      </Button>
    </div>
  );
}
