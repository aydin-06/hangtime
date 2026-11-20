import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  // Tide Poster buttons: a 2 px deep-sea outline, a 14 px corner (even when a call site asks for a pill), at least 44 px tall.
  "group/button inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl! border-2 border-ink bg-clip-padding text-[0.95rem] font-semibold whitespace-nowrap transition-[transform,box-shadow,background-color,opacity] duration-100 ease-out outline-hidden select-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-cypress disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // Sea-teal fill, white Fredoka text, a coral offset shadow that shrinks as the button is pressed in.
        default:
          "bg-primary font-display text-primary-foreground shadow-[3px_3px_0_var(--terracotta)] hover:bg-primary/90 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0_var(--terracotta)] motion-reduce:active:translate-x-0 motion-reduce:active:translate-y-0 motion-reduce:active:shadow-[3px_3px_0_var(--terracotta)]",
        outline:
          "bg-surface font-display text-ink hover:bg-sand aria-expanded:bg-sand active:translate-y-px motion-reduce:active:translate-y-0",
        secondary:
          "bg-surface font-display text-ink hover:bg-sand aria-expanded:bg-sand active:translate-y-px motion-reduce:active:translate-y-0",
        ghost:
          "border-transparent hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground",
        destructive:
          "bg-destructive font-display text-white hover:bg-destructive/90 active:translate-y-px motion-reduce:active:translate-y-0",
        link: "border-transparent text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-11 gap-2 px-5 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        xs: "h-11 gap-1 px-3 text-[0.8125rem] has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-11 gap-1.5 px-3.5 text-[0.875rem] has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-12 gap-1.5 px-5 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        // Round icon buttons keep their circle.
        icon: "size-11 rounded-full!",
        "icon-xs": "size-11 rounded-full!",
        "icon-sm": "size-11 rounded-full!",
        "icon-lg": "size-12 rounded-full!",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
