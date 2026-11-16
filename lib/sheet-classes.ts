/**
 * Turns a bottom Sheet into a right-hand panel from 1024 px wide.
 *
 * The base bottom-sheet style sets `left: 0`, `right: 0`, `height: auto` and a top border with an
 * attribute selector (`data-[side=bottom]:`), which beats a plain `lg:` utility. Overrides therefore
 * need the same `data-[side=bottom]:` selector or they silently lose and the panel opens on the left.
 * Add the width yourself, for example `lg:w-[28rem] lg:max-w-md`.
 */
export const RIGHT_PANEL_FROM_LG =
  "lg:data-[side=bottom]:left-auto lg:data-[side=bottom]:right-0 lg:data-[side=bottom]:inset-y-0 lg:data-[side=bottom]:h-full lg:data-[side=bottom]:max-h-none lg:data-[side=bottom]:border-t-0 lg:border-l lg:rounded-none";
