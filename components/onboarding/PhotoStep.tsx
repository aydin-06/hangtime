"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Camera } from "lucide-react";
import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { useAvatarUpload } from "@/components/settings/useAvatarUpload";
import { WELCOME_PRIMARY, WELCOME_TEXT_BUTTON, WelcomeHeading } from "@/components/onboarding/parts";
import { AVATAR_ACCEPT } from "@/lib/avatar";

export function PhotoStep({ userId, name, color, avatarUrl }: { userId: string; name: string; color: string; avatarUrl: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState(!!avatarUrl);
  const { preview, pending, onPick } = useAvatarUpload(userId, () => setSaved(true));
  const src = preview ?? avatarUrl;
  const initial = (name.trim().charAt(0) || "?").toUpperCase();
  const choose = () => input.current?.click();

  return (
    <div className="flex flex-1 flex-col">
      <input ref={input} type="file" accept={AVATAR_ACCEPT} className="sr-only" aria-label="Choose a profile photo" onChange={onPick} tabIndex={-1} />

      <div className="relative mx-auto mb-6 mt-1 size-[168px]">
        <span aria-hidden className="absolute -inset-3 rounded-full border-2 border-dashed border-[#CFC6B6]" />
        <MemberAvatar name={name} color={color} size={168} src={src} className="[&]:text-[72px] font-display" />
        <button
          type="button"
          onClick={choose}
          disabled={pending}
          aria-label={saved ? "Change photo" : "Choose a photo"}
          className="absolute bottom-1 right-1 flex size-11 items-center justify-center rounded-full border-[3px] border-paper bg-cypress text-white shadow-md hover:bg-cypress/90"
        >
          <Camera aria-hidden className="size-5" />
        </button>
      </div>

      <WelcomeHeading
        title="Add a profile photo"
        help={saved ? "Looking good. This is how friends will spot you." : `So friends can spot you at a glance. Until then, you're the letter ${initial} in your colour.`}
      />

      <div aria-hidden className="mt-5 rounded-2xl bg-sand px-4 py-3.5">
        <p className="text-[0.6875rem] font-bold tracking-[0.08em] text-muted-foreground">WHERE IT SHOWS UP</p>
        <div className="mt-3 grid grid-cols-3 items-end gap-2 text-center text-xs font-semibold">
          <div className="space-y-1.5">
            <div className="mx-auto flex size-10 items-center justify-center rounded-full rounded-br-none bg-terracotta-deep" style={{ transform: "rotate(45deg)" }}>
              <span style={{ transform: "rotate(-45deg)" }}>
                <MemberAvatar name={name} color={color} size={26} src={src} ring />
              </span>
            </div>
            <p>Map pin</p>
          </div>
          <div className="space-y-1.5">
            <div className="mx-auto flex h-10 w-[72px] items-center justify-center gap-0.5 rounded-lg bg-[#5FC1C4]">
              <MemberAvatar name={name} color={color} size={20} src={src} ring />
              <MemberAvatar name="J" color="#6C8F3C" size={20} ring />
              <span className="rounded-full bg-white px-1 text-[0.625rem]">+3</span>
            </div>
            <p>Calendar</p>
          </div>
          <div className="space-y-1.5">
            <div className="mx-auto flex h-10 w-[72px] items-center gap-1.5">
              <MemberAvatar name={name} color={color} size={26} src={src} />
              <span className="flex flex-1 flex-col gap-1">
                <span className="h-1.5 rounded-full bg-[#CFC6B6]" />
                <span className="h-1.5 w-2/3 rounded-full bg-[#CFC6B6]" />
              </span>
            </div>
            <p>Posts</p>
          </div>
        </div>
      </div>

      <div className="mt-auto space-y-1 pt-8">
        {saved ? (
          <>
            <Link href="/welcome/home" className={WELCOME_PRIMARY}>
              Next
            </Link>
            <button type="button" onClick={choose} disabled={pending} className={WELCOME_TEXT_BUTTON}>
              {pending ? "Uploading…" : "Change photo"}
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={choose} disabled={pending} className={WELCOME_PRIMARY}>
              {pending ? "Uploading…" : "Choose a photo"}
            </button>
            <Link href="/welcome/home" className={WELCOME_TEXT_BUTTON}>
              Skip for now
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
