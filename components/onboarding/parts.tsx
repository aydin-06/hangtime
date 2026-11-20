import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

/** Title (Fredoka 28) and one line of muted help (Nunito 15), as on every welcome board. */
export function WelcomeHeading({ title, help, className }: { title: string; help?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-2", className)}>
      <h1 className="font-display text-[28px] font-semibold leading-[1.15]">{title}</h1>
      {help && <p className="text-[15px] leading-snug text-muted-foreground">{help}</p>}
    </div>
  );
}

/** The main button: 52 px tall, full width, the shared teal button with its coral offset shadow. */
export const WELCOME_PRIMARY = buttonVariants({ size: "lg", className: "h-[52px] w-full px-6 text-base text-white no-underline hover:text-white" });
/** The text button under it. */
export const WELCOME_TEXT_BUTTON =
  "inline-flex min-h-11 w-full items-center justify-center rounded-full text-[15px] font-semibold text-cypress no-underline hover:underline underline-offset-4";
