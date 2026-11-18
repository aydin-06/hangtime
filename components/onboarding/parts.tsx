import { cn } from "@/lib/utils";

/** Title (Fraunces 28) and one line of muted help (Figtree 15), as on every welcome board. */
export function WelcomeHeading({ title, help, className }: { title: string; help?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-2", className)}>
      <h1 className="font-display text-[28px] font-semibold leading-[1.15]">{title}</h1>
      {help && <p className="text-[15px] leading-snug text-muted-foreground">{help}</p>}
    </div>
  );
}

/** The main button: 52 px tall, full width, cypress pill. */
export const WELCOME_PRIMARY =
  "inline-flex h-[52px] w-full items-center justify-center rounded-full bg-cypress px-6 text-base font-semibold text-white no-underline transition-colors duration-150 hover:bg-cypress/90 hover:text-white disabled:opacity-60";
/** The text button under it. */
export const WELCOME_TEXT_BUTTON =
  "inline-flex min-h-11 w-full items-center justify-center rounded-full text-[15px] font-semibold text-cypress no-underline hover:underline underline-offset-4";
