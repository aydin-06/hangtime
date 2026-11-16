// One place to rename the scheduling half of the app. "Hangtime Scheduler" in headings,
// "Scheduler" in navigation. Change SCHEDULER_NAME and both follow.
export const SCHEDULER_NAME = "Scheduler";

/** The heading used on the scheduler's own pages, for example "Hangtime Scheduler". */
export const schedulerHeading = (appName: string) => `${appName} ${SCHEDULER_NAME}`;
