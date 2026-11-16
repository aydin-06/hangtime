/** The message an admin sends to someone they're inviting: the login link and the invite code together. */
export function buildInviteMessage(opts: {
  groupName: string;
  appName: string;
  siteUrl: string; // no trailing slash needed
  code: string;
}): string {
  const login = `${opts.siteUrl.replace(/\/+$/, "")}/login`;
  return [
    `You're invited to join ${opts.groupName} on ${opts.appName}.`,
    "",
    `1. Open ${login}`,
    "2. Enter your email and the sign-in code we send you",
    `3. When it asks for an invite code, enter: ${opts.code}`,
  ].join("\n");
}
