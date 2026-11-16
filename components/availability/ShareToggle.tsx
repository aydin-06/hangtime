"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { setShareDetails } from "@/lib/actions/profile";

/** "Show what I'm busy with": off by default, so friends only ever see "busy". */
export function ShareToggle({ initial }: { initial: boolean }) {
  const [share, setShare] = useState(initial);

  async function toggle(next: boolean) {
    setShare(next);
    const res = await setShareDetails(next);
    if (!res.ok) {
      setShare(!next);
      toast.error(res.error);
    }
  }

  return (
    <div className="card-surface flex items-center justify-between gap-4 p-4">
      <div>
        <Label htmlFor="share-details" className="text-base font-semibold">
          Show what I&apos;m busy with
        </Label>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Friends see only &lsquo;busy&rsquo; unless you turn this on.
        </p>
      </div>
      <Switch id="share-details" checked={share} onCheckedChange={toggle} />
    </div>
  );
}
