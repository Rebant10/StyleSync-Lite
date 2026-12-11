import { memo, useState } from "react";
import { ModelImage } from "@/components/model3d/ModelView";
import { AccessoryArt, PerfumeArt, WatchArt } from "@/components/ItemArt";
import { assetUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

/**
 * A wardrobe item's picture: the background-free cut-out if detection made one, then the original photo,
 * otherwise a drawing generated from its metadata.
 */
export const ItemThumb = memo(function ItemThumb({ item, gender = "male", className, rounded = "rounded-xl", fit = "cover", preferPhoto = false }) {
  const [broken, setBroken] = useState({});
  if (!item) return <div className={cn("bg-muted", rounded, className)} />;
  const main = item.category?.main;
  const cutout = !preferPhoto && item.cutoutUrl && !broken.cutout ? assetUrl(item.cutoutUrl) : null;
  const photo = !cutout && item.imageUrl && !broken.photo ? assetUrl(item.imageUrl) : null;
  const alt = item.name || item.category?.sub || "Wardrobe item";
  return (
    <div className={cn("relative overflow-hidden bg-muted/60", rounded, className)}>
      {cutout ? (
        <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_50%_40%,var(--color-background),var(--color-muted))] p-[8%]">
          <img
            src={cutout}
            alt={alt}
            loading="lazy"
            decoding="async"
            onError={() => setBroken((b) => ({ ...b, cutout: true }))}
            className="h-full w-full object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.18)]"
          />
        </div>
      ) : photo ? (
        <img
          src={photo}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setBroken((b) => ({ ...b, photo: true }))}
          className={cn("h-full w-full", fit === "contain" ? "object-contain" : "object-cover")}
        />
      ) : (
        <div className={cn("flex h-full w-full items-center justify-center bg-gradient-to-b from-muted/30 to-muted", ["watch", "perfume", "accessory"].includes(main) ? "p-[12%]" : "p-[6%]")}>
          {main === "watch" ? (
            <WatchArt item={item} />
          ) : main === "perfume" ? (
            <PerfumeArt item={item} />
          ) : main === "accessory" ? (
            <AccessoryArt item={item} />
          ) : (
            <ModelImage ghost profile={{ gender }} outfit={{ [main]: item }} alt={alt} size={[240, 260]} />
          )}
        </div>
      )}
    </div>
  );
});
