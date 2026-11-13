"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Check, Copy, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { whatsappUrl } from "@/lib/whatsapp";
import { cn } from "@/lib/utils";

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
        className="inline-flex h-[52px] items-center justify-center gap-2.5 rounded-full bg-cypress text-base font-semibold text-white no-underline shadow-[0_1px_2px_rgba(30,42,38,.12)] transition-all duration-150 ease-out hover:bg-cypress/90 active:scale-[0.99]"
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
