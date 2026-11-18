/**
 * Where to find a calendar's private link (or an .ics file), for Google, Outlook and Apple. One copy, shared by
 * Settings ("Where do I find my link?") and the welcome steps.
 */
export type HowTo = { id: "google" | "outlook" | "apple"; title: string; link: string[]; file: string[]; note?: string };

export const HOW_TO: Record<HowTo["id"], HowTo> = {
  google: {
    id: "google",
    title: "Google Calendar",
    link: [
      "Open calendar.google.com on a computer and click the gear, then Settings.",
      "Under \"Settings for my calendars\" on the left, click your calendar.",
      "Scroll to \"Integrate calendar\" and copy \"Secret address in iCal format\" (not the Public URL).",
    ],
    file: ["Settings, then Import & export, then Export. Unzip it and upload the .ics file."],
    note: "If you don't see the secret address, your account's admin has turned it off. Use a personal calendar or the file upload.",
  },
  outlook: {
    id: "outlook",
    title: "Outlook",
    link: [
      "Open Outlook on the web, then Settings, Calendar, Shared calendars.",
      "Under \"Publish a calendar\", pick your calendar and \"Can view all details\", then Publish.",
      "Copy the ICS link it shows.",
    ],
    file: ["In the Outlook desktop app: File, Save Calendar, and choose iCalendar format."],
    note: "School and work accounts sometimes block publishing. Personal outlook.com calendars usually work.",
  },
  apple: {
    id: "apple",
    title: "Apple (iPhone, iPad, Mac)",
    link: [
      "iPhone: Calendar, Calendars, tap the (i) next to your calendar, turn on Public Calendar, then Share Link and copy it.",
      "Mac: right-click the calendar in the sidebar, Share Calendar, tick Public Calendar, then Copy Link.",
    ],
    file: ["Mac only: File, Export, Export\u2026 saves an .ics file. On iPhone, use the link."],
    note: "Anyone with the link can read that calendar, so keep it to yourself.",
  },
};

/** The order Settings lists them in. */
export const HOW_TO_LIST: HowTo[] = [HOW_TO.google, HOW_TO.outlook, HOW_TO.apple];
