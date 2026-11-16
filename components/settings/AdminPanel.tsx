"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Copy, RefreshCw, Send, Share2, UserMinus, UserPlus } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { removeMember, rotateInviteCode, setTripPlanner } from "@/lib/actions/admin";
import { publicEnv } from "@/lib/env";
import { buildInviteMessage } from "@/lib/invite";
import { whatsappUrl } from "@/lib/whatsapp";

type MemberRow = { id: string; name: string; color: string; avatarUrl?: string | null; isAdmin: boolean; isTripPlanner: boolean };

export function AdminPanel({
  initialCode,
  groupName,
  storageBytes,
  members,
  meId,
}: {
  initialCode: string | null;
  groupName: string;
  storageBytes: number;
  members: MemberRow[];
  meId: string;
}) {
  const [code, setCode] = useState(initialCode);
  const [list, setList] = useState(members);
  const [copied, setCopied] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [toRemove, setToRemove] = useState<MemberRow | null>(null);
  const [pending, startTransition] = useTransition();

  async function copy() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy. Select the code and copy it by hand.");
    }
  }

  // The invite message: the login link and the current code together. Falls back to this page's
  // own address if NEXT_PUBLIC_SITE_URL isn't set.
  const inviteMessage = code
    ? buildInviteMessage({
        groupName,
        appName: publicEnv.appName,
        siteUrl: publicEnv.siteUrl || (typeof window !== "undefined" ? window.location.origin : ""),
        code,
      })
    : "";

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteMessage);
      setInviteCopied(true);
      setTimeout(() => setInviteCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy. Select the message and copy it by hand.");
    }
  }

  /** The system share menu (Messages, WhatsApp, Mail, AirDrop…) where the browser has one; otherwise copy. */
  async function shareInvite() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text: inviteMessage });
      } catch (e) {
        if (!(e instanceof DOMException && e.name === "AbortError")) toast.error("Couldn't open the share menu.");
      }
      return;
    }
    await copyInvite();
    toast.success("Message copied. Paste it wherever you like.");
  }

  function rotate() {
    startTransition(async () => {
      const res = await rotateInviteCode();
      setConfirmRotate(false);
      if (!res.ok) return void toast.error(res.error);
      setCode(res.data);
      toast.success("New invite code created");
    });
  }

  function togglePlanner(m: MemberRow, value: boolean) {
    const prev = list;
    setList((l) => l.map((x) => (x.id === m.id ? { ...x, isTripPlanner: value } : x)));
    startTransition(async () => {
      const res = await setTripPlanner(m.id, value);
      if (!res.ok) {
        setList(prev);
        toast.error(res.error);
      }
    });
  }

  function remove() {
    const target = toRemove;
    if (!target) return;
    startTransition(async () => {
      const res = await removeMember(target.id);
      setToRemove(null);
      if (!res.ok) return void toast.error(res.error);
      setList((l) => l.filter((m) => m.id !== target.id));
      toast.success(`${target.name} was removed`);
    });
  }

  return (
    <section className="card-surface space-y-5 p-5" aria-labelledby="admin-heading">
      <div>
        <h2 id="admin-heading" className="text-xl">
          Admin
        </h2>
        <p className="text-sm text-muted-foreground">Only admins see this.</p>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Invite code</p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="select-all rounded-xl bg-sand px-4 py-2.5 font-mono text-lg tracking-wider">
            {code ?? "unavailable"}
          </code>
          <Button type="button" variant="outline" onClick={copy} disabled={!code}>
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
          </Button>
          <Button type="button" variant="outline" onClick={() => setConfirmRotate(true)}>
            <RefreshCw /> Rotate
          </Button>
        </div>
        <Button type="button" onClick={() => setInviting(true)} disabled={!code}>
          <UserPlus /> Invite someone
        </Button>
        <p className="text-sm text-muted-foreground">
          Share this once with each friend. Rotating it stops the old code from working; existing
          members stay.
        </p>
        <p className="text-sm text-muted-foreground">
          Trip planners can create trips and approve edits to trip details. Admins are always trip planners.
        </p>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">
          Storage used: {Math.round(storageBytes / (1024 * 1024)).toLocaleString()} of 1,000 MB
        </p>
        <div className="h-2 overflow-hidden rounded-full bg-sand" role="progressbar" aria-label="Photo and video storage used" aria-valuemin={0} aria-valuemax={1000} aria-valuenow={Math.round(storageBytes / (1024 * 1024))}>
          <div className="h-full rounded-full bg-cypress" style={{ width: `${Math.min(100, (storageBytes / (1000 * 1024 * 1024)) * 100)}%` }} />
        </div>
        <p className="text-sm text-muted-foreground">New uploads are paused at 900 MB, so there is always room left.</p>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Members ({list.length})</p>
        <ul className="divide-y divide-line">
          {list.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <MemberAvatar name={m.name} color={m.color} size={36} src={m.avatarUrl} />
              <span className="min-w-0 flex-1 truncate font-medium">{m.name}</span>
              {m.isAdmin && <Badge variant="secondary">Admin</Badge>}
              <label className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
                Trip planner
                <Switch
                  aria-label={`${m.name} is a trip planner`}
                  checked={m.isAdmin || m.isTripPlanner}
                  disabled={m.isAdmin || pending}
                  onCheckedChange={(v) => togglePlanner(m, v)}
                />
              </label>
              {m.id !== meId && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${m.name}`}
                  onClick={() => setToRemove(m)}
                >
                  <UserMinus />
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>

      <Dialog open={inviting} onOpenChange={setInviting}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Invite someone</DialogTitle>
            <DialogDescription>Send this message to whoever you want. It has the login link and the invite code.</DialogDescription>
          </DialogHeader>
          <pre className="whitespace-pre-wrap break-words rounded-xl bg-sand p-3 font-sans text-sm leading-relaxed text-ink">{inviteMessage}</pre>
          <div className="flex flex-col gap-2">
            <Button type="button" size="lg" onClick={shareInvite}>
              <Share2 /> Share…
            </Button>
            <a
              href={whatsappUrl(inviteMessage)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-line bg-surface text-[0.9375rem] font-semibold text-ink no-underline transition-colors duration-150 hover:bg-sand"
            >
              <Send className="size-4" aria-hidden /> Send to WhatsApp
            </a>
            <Button type="button" variant="ghost" className="text-cypress" onClick={copyInvite}>
              {inviteCopied ? <Check /> : <Copy />} {inviteCopied ? "Copied" : "Copy message"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmRotate} onOpenChange={setConfirmRotate}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rotate the invite code?</AlertDialogTitle>
            <AlertDialogDescription>
              The current code stops working right away. Members already in the group are not
              affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={rotate} disabled={pending}>
              Rotate code
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!toRemove} onOpenChange={(o) => !o && setToRemove(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {toRemove?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This deletes their profile and everything they added: busy times, home pin, RSVPs and
              the plans they created. It can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep them</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remove} disabled={pending}>
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
