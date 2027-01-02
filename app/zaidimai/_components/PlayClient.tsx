"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import Link from "next/link";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { sb } from "@/lib/party/supabase";
import { useLiveEvent, type Live } from "@/lib/party/live";
import { resume } from "@/lib/party/engine/host";
import { errorText, usePartyT, type T } from "@/lib/party/i18n";
import { skinOf } from "@/lib/party/theme";
import { resizeImage } from "@/lib/party/image";
import type { PartyPeek } from "@/lib/party/server";
import type { AvatarKind, PartyPlayer, SessionRow } from "@/lib/party/types";
import { Avatar, Centered, Fit, Loading, ThemeRoot, Window } from "@/components/party/ui";
import { PhoneView } from "@/components/party/PhoneView";
import { CHARACTERS, Character, characterOf } from "@/components/party/characters";

type Props = {
  code: string;
  userId: string | null;
  isHost: boolean;
  peek: PartyPeek | null;
  /** full row when this visitor owns it or already plays in it */
  initialSession: SessionRow | null;
  me: { name: string; avatarUrl: string | null };
};

export function PlayClient(props: Props) {
  const d = usePartyT();
  const [session, setSession] = useState<SessionRow | null>(props.initialSession);
  const [userId, setUserId] = useState<string | null>(props.userId);
  const [joined, setJoined] = useState<boolean | null>(props.userId ? null : false);
  const theme = session?.theme ?? props.peek?.theme;
  const status = session?.status ?? props.peek?.status;

  useEffect(() => {
    if (!userId || !session) {
      if (!session) setJoined(false);
      return;
    }
    void sb().from("party_players").select("kicked").eq("session_id", session.id).eq("user_id", userId).maybeSingle()
      .then(({ data }) => setJoined(!!data && !(data as { kicked: boolean }).kicked));
  }, [session, userId]);

  const hostBar = props.isHost && <HostBar code={props.code} status={status} d={d} />;

  if (props.isHost && status === "draft") {
    return (
      <ThemeRoot theme={theme}>
        {hostBar}
        <Centered>
          <div className="text-6xl">🎮</div>
          <h1 className="font-pg-display text-4xl">{theme?.title || session?.title}</h1>
          <p className="text-pg-muted">{d.draftHint}</p>
        </Centered>
      </ThemeRoot>
    );
  }
  if (joined === null) {
    return <ThemeRoot theme={theme}><Loading /></ThemeRoot>;
  }
  if (!joined) {
    if (status === "finished") {
      return (
        <ThemeRoot theme={theme}>
          {hostBar}
          <Centered>
            <div className="text-6xl">🏆</div>
            <p>{d.errors.session_finished}</p>
            {session && <Link className="pg-btn" href={`/zaidimai/${props.code}/rezultatai`}>{d.results}</Link>}
          </Centered>
        </ThemeRoot>
      );
    }
    return (
      <ThemeRoot theme={theme}>
        {hostBar}
        <JoinForm code={props.code} peek={props.peek} me={props.me} userId={userId} d={d}
          onJoined={async (uid) => {
            setUserId(uid);
            const { data } = await sb().from("party_sessions").select("*").eq("code", props.code).single();
            setSession(data as SessionRow);
            setJoined(true);
          }} />
      </ThemeRoot>
    );
  }
  if (!session || !userId) return null;
  return <Playing session={session} userId={userId} code={props.code} me={props.me} hostBar={hostBar} isHost={props.isHost} onKicked={() => setJoined(false)} />;
}

function HostBar({ code, status, d }: { code: string; status?: string; d: T }) {
  const base = `/zaidimai/${code}`;
  return (
    <div className="relative z-20 flex flex-wrap items-center justify-center gap-2 bg-black/5 px-3 py-2 text-sm">
      <a className="pg-btn py-2" href={`${base}/tv`} target="_blank" rel="noreferrer">📺 {d.openTv}</a>
      <Link className="pg-btn pg-btn-ghost py-2" href={`${base}/valdymas`}>🎛 {d.openRemote}</Link>
      <Link className="pg-btn pg-btn-ghost py-2" href={`${base}/redaguoti`}>✏️ {d.editProgram}</Link>
      {status === "finished" && <Link className="pg-btn pg-btn-ghost py-2" href={`${base}/rezultatai`}>🏆 {d.results}</Link>}
    </div>
  );
}

/** Make sure there is a session to join with: the visitor's own, or a guest (anonymous) one. */
async function ensureSession(captcha: React.RefObject<TurnstileInstance | null>): Promise<string> {
  const { data } = await sb().auth.getUser();
  if (data.user) return data.user.id;
  let captchaToken: string | undefined;
  try {
    captchaToken = await captcha.current?.getResponsePromise();
  } catch {
    /* no captcha configured — carry on without one */
  }
  const { data: anon, error } = await sb().auth.signInAnonymously({ options: { captchaToken } });
  if (error || !anon.user) {
    captcha.current?.reset();
    throw error ?? new Error("generic");
  }
  return anon.user.id;
}

type Joining = { code: string; name: string; kind: AvatarKind; avatar: string };
/** Joins, or for someone already in, changes their name and avatar: the database keeps one row per player. */
async function joinParty({ code, name, kind, avatar }: Joining) {
  const { error } = await sb().rpc("party_join", { p_code: code, p_name: name, p_avatar_kind: kind, p_avatar: avatar });
  if (error) throw error;
}

function randomFree(taken: string[]) {
  const free = CHARACTERS.filter((c) => !taken.includes(c.id));
  const pool = free.length ? free : CHARACTERS;
  return pool[Math.floor(Math.random() * pool.length)].id;
}

/** Exported for the design preview (/zaidimai/perziura?view=join), which passes `preview` so nothing is fetched. */
export function JoinForm({ code, peek, me, userId, d, onJoined, preview = false, current, onCancel, save = joinParty }: {
  code: string; peek: PartyPeek | null; me: Props["me"]; userId: string | null; d: T; onJoined: (uid: string) => void; preview?: boolean;
  /** already in: the form starts from what they have now and saves changes instead of joining */
  current?: PartyPlayer; onCancel?: () => void; save?: typeof joinParty;
}) {
  const mode = peek?.avatar_mode ?? "either";
  const canPhoto = mode !== "emoji";
  const canChar = mode !== "photo";
  const lang = useLocale() === "en" ? "en" : "lt";
  const captcha = useRef<TurnstileInstance>(null);
  const [name, setName] = useState(current?.display_name ?? me.name);
  const [photo, setPhoto] = useState<string | null>(!canPhoto ? null : current?.avatar_kind === "photo" ? current.avatar : me.avatarUrl);
  const [kind, setKind] = useState<AvatarKind>(mode === "photo" || (canPhoto && (current ? current.avatar_kind === "photo" : me.avatarUrl)) ? "photo" : "character");
  // characters other players hold: from the server render, then refreshed while this screen is open
  const [taken, setTaken] = useState<string[]>(peek?.taken ?? []);
  const [char, setChar] = useState(() => (current?.avatar_kind === "character" ? current.avatar : randomFree(peek?.taken ?? [])));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const avatarValue = kind === "photo" ? photo : char;

  const refreshTaken = async () => {
    const { data } = await sb().rpc("party_peek", { p_code: code });
    const list = (data as { taken?: string[] } | null)?.taken;
    if (list) setTaken(list);
  };
  useEffect(() => {
    if (!canChar || preview) return;
    const id = setInterval(() => { if (!document.hidden) void refreshTaken(); }, 4000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canChar, code, preview]);
  // someone else took mine while I was typing my name: move to a free one and say so
  useEffect(() => {
    if (kind === "character" && taken.includes(char)) {
      setChar(randomFree(taken));
      setErr(d.errors.avatar_taken);
    }
  }, [taken, char, kind, d]);

  if (!peek) {
    return <Centered><Window><p className="text-lg">{d.notStarted}</p></Window></Centered>;
  }

  const upload = async (file: File) => {
    setBusy(true);
    setErr("");
    try {
      const uid = userId ?? (await ensureSession(captcha));
      const blob = await resizeImage(file, 320, true);
      const path = `avatars/${uid}.${Date.now()}.jpg`;
      const { error } = await sb().storage.from("party").upload(path, blob, { contentType: "image/jpeg", upsert: true });
      if (error) throw error;
      setPhoto(path);
      setKind("photo");
    } catch (e) {
      setErr(errorText(d, e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pg-phone pg-phone-form"><Window title={skinOf(peek.theme).windowTitle?.("join")}>
    <form className="flex w-full flex-col gap-5" onSubmit={async (e) => {
      e.preventDefault();
      if (!avatarValue) { setErr(d.errors.bad_avatar); return; }
      setBusy(true);
      setErr("");
      try {
        const uid = await ensureSession(captcha);
        await save({ code, name, kind, avatar: avatarValue });
        onJoined(uid);
      } catch (x) {
        setErr(errorText(d, x));
        setBusy(false);
        if (String((x as { message?: string })?.message).includes("avatar_taken")) void refreshTaken();
      }
    }}>
      {/* on top: under the character grid nobody would find it */}
      {onCancel && <button type="button" className="-mb-4 min-h-11 self-start pr-4 font-semibold underline underline-offset-4" onClick={onCancel}>← {d.cancelEdit}</button>}
      <div className="text-center">
        {current ? (
          <>
            <Fit as="h1" max={32} min={20} maxHeight={90} className="pg-title w-full text-center">{d.editMe}</Fit>
            <p className="mt-2 text-pretty text-pg-muted">{d.editMeHint}</p>
          </>
        ) : (
          <>
            <div className="text-sm uppercase tracking-[0.3em] text-pg-muted">{peek.year}</div>
            <Fit as="h1" max={48} min={24} maxHeight={130} className="pg-title w-full text-center">{peek.theme.title || peek.title}</Fit>
            <p className="mt-2 text-pg-muted">{d.joinTitle}</p>
          </>
        )}
      </div>
      {/* name first: on a phone it and the pinned button are both on the first screen */}
      <div>
        <label className="pg-label" htmlFor="name">{d.name}</label>
        <input id="name" className="pg-input" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} autoComplete="given-name" required />
      </div>
      <div className="flex flex-col items-center gap-3">
        <span key={avatarValue ?? "none"} className="pg-pop">
          {avatarValue ? <Avatar kind={kind} value={avatarValue} size={112} className="pg-idle" /> : <span className="pg-avatar" style={{ width: 112, height: 112 }} />}
        </span>
        {kind === "character" && <span className="-mt-1 font-semibold">{characterOf(char)?.name[lang]}</span>}
        {canPhoto && (
          <label className={`pg-btn pg-btn-ghost ${busy ? "opacity-50" : ""}`}>
            📷 {busy ? d.uploading : photo ? d.retakePhoto : d.takePhoto}
            {/* no `capture`: it skipped the phone's own choice and allowed only a new selfie, never a picture from the gallery */}
            <input type="file" accept="image/*" className="sr-only" disabled={busy}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
          </label>
        )}
        {canChar && (
          <>
            <span className="text-sm text-pg-muted">{canPhoto ? d.orEmoji : d.pickCharacter}</span>
            <div className="grid w-full grid-cols-6 gap-1.5" role="radiogroup" aria-label={d.pickCharacter}>
              {CHARACTERS.map((c) => {
                const isTaken = taken.includes(c.id);
                const on = kind === "character" && char === c.id;
                return (
                  <button type="button" key={c.id} role="radio" aria-checked={on} disabled={isTaken}
                    aria-label={isTaken ? `${c.name[lang]}, ${d.takenBy}` : c.name[lang]} title={c.name[lang]}
                    onClick={() => { setChar(c.id); setKind("character"); setErr(""); }}
                    className="pg-pick" data-on={on || undefined} data-taken={isTaken || undefined}>
                    <Character id={c.id} size={52} blink={false} className="h-auto w-full" />
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
      {process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !userId && (
        <Turnstile ref={captcha} siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY} options={{ size: "invisible" }} />
      )}
      {err && <p role="alert" className="pg-urgent text-center">{err}</p>}
      {/* the form may be taller than the phone (character grid): the button stays pinned in view */}
      <button className="pg-btn pg-sticky-cta text-xl" disabled={busy || !name.trim()}>{current ? d.saveMe : d.letsGo}</button>
    </form>
    </Window></div>
  );
}

function Playing({ session, userId, code, me: profile, hostBar, isHost, onKicked }: { session: SessionRow; userId: string; code: string; me: Props["me"]; hostBar: React.ReactNode; isHost: boolean; onKicked: () => void }) {
  const live = useLiveEvent(session.id, "player", userId);
  const d = usePartyT();
  const ev = live.event;
  const me = live.players.find((p) => p.user_id === userId);
  if (me?.kicked) {
    return (
      <ThemeRoot theme={ev?.theme ?? session.theme}>
        <Centered><Window title={d.kicked}><p className="mb-4 text-lg">{d.kicked}</p><button className="pg-btn" onClick={onKicked}>OK</button></Window></Centered>
      </ThemeRoot>
    );
  }
  if (!ev) return <ThemeRoot theme={session.theme}><Loading /></ThemeRoot>;
  return <PlayerScreen live={live} d={d} userId={userId} code={code} me={profile} top={hostBar} onResume={isHost ? () => resume(ev.id) : undefined} />;
}

/**
 * The player's phone, plus the way back to their name and picture while everyone is
 * still gathering. It closes by itself when the game starts, so nobody misses a round.
 * Exported for the design preview, which passes a fake `save`.
 */
export function PlayerScreen({ live, d, userId, code, me: profile, top, onResume, preview, save }: {
  live: Live; d: T; userId: string; code: string; me: Props["me"]; top?: React.ReactNode; onResume?: () => Promise<unknown>; preview?: boolean; save?: typeof joinParty;
}) {
  const [editing, setEditing] = useState(false);
  const ev = live.event;
  if (!ev) return null;
  const mine = live.players.find((p) => p.user_id === userId);
  const canEdit = ev.phase === "lobby" && ev.status === "lobby" && !!mine;
  if (!editing || !canEdit) {
    return <PhoneView live={live} d={d} userId={userId} code={code} top={top} onResume={onResume} onEditMe={canEdit ? () => setEditing(true) : undefined} />;
  }
  const taken = live.players.filter((p) => p.user_id !== userId && !p.kicked && p.avatar_kind === "character").map((p) => p.avatar);
  return (
    <ThemeRoot theme={ev.theme}>
      {top}
      <JoinForm code={code} me={profile} userId={userId} d={d} preview={preview} save={save} current={mine} onCancel={() => setEditing(false)}
        peek={{ id: ev.id, code, title: ev.title, year: ev.year, theme: ev.theme, avatar_mode: ev.settings.avatar_mode ?? "either", status: ev.status, taken }}
        onJoined={() => { setEditing(false); void live.refetch(); }} />
    </ThemeRoot>
  );
}
