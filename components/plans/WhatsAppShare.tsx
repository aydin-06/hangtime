"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Check, Copy, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { whatsappUrl } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

/**
 * "Send to WhatsApp" opens wa.me with the message prefilled and no phone
 * number, so WhatsApp asks which chat to send to. "Copy message" is the fallback.
 */
export function WhatsAppShare({
  message,
  showPreview = false,
  className,
}: {
  message: string;
  showPreview?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy. Long-press the preview to copy it.");
    }
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <a
        href={whatsappUrl(message)}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonVariants({ size: "lg", className: "h-[52px] gap-2.5 text-base text-white no-underline hover:text-white" })}
      >
        <Send className="size-5" aria-hidden /> Send to WhatsApp
      </a>
      <Button type="button" variant="ghost" onClick={copy} className="text-cypress">
        {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy message"}
      </Button>
      {showPreview && (
        <pre className="whitespace-pre-wrap rounded-xl bg-sand p-3 font-sans text-sm text-ink">
          {message}
        </pre>
      )}
    </div>
  );
}
