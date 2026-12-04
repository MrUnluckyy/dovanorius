"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { sb } from "@/lib/party/supabase";
import { useLiveEvent } from "@/lib/party/live";
import { errorText, usePartyT, type T } from "@/lib/party/i18n";
import { skinOf } from "@/lib/party/theme";
import { resizeImage } from "@/lib/party/image";
import type { PartyPeek } from "@/lib/party/server";
import type { AvatarKind, SessionRow } from "@/lib/party/types";
import { Avatar, Centered, Fit, Loading, ThemeRoot, Window } from "@/components/party/ui";
import { PhoneView } from "@/components/party/PhoneView";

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
  return <Playing session={session} userId={userId} code={props.code} hostBar={hostBar} onKicked={() => setJoined(false)} />;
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

function JoinForm({ code, peek, me, userId, d, onJoined }: {
  code: string; peek: PartyPeek | null; me: Props["me"]; userId: string | null; d: T; onJoined: (uid: string) => void;
}) {
  const mode = peek?.avatar_mode ?? "either";
  const canPhoto = mode !== "emoji";
  const canEmoji = mode !== "photo";
  const captcha = useRef<TurnstileInstance>(null);
  const [name, setName] = useState(me.name);
  const [photo, setPhoto] = useState<string | null>(canPhoto ? me.avatarUrl : null);
  const [kind, setKind] = useState<AvatarKind>(mode === "photo" || (canPhoto && me.avatarUrl) ? "photo" : "emoji");
  const emojis = skinOf(peek?.theme).avatars;
  const [emoji, setEmoji] = useState(() => emojis[Math.floor(Math.random() * emojis.length)]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const avatarValue = kind === "photo" ? photo : emoji;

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
    <div className="pg-phone"><Window title={skinOf(peek.theme).windowTitle?.("join")}>
    <form className="flex w-full flex-col gap-5" onSubmit={async (e) => {
      e.preventDefault();
      if (!avatarValue) { setErr(d.errors.bad_avatar); return; }
      setBusy(true);
      setErr("");
      try {
        const uid = await ensureSession(captcha);
        const { error } = await sb().rpc("party_join", { p_code: code, p_name: name, p_avatar_kind: kind, p_avatar: avatarValue });
        if (error) throw error;
        onJoined(uid);
      } catch (x) {
        setErr(errorText(d, x));
        setBusy(false);
      }
    }}>
      <div className="text-center">
        <div className="text-sm uppercase tracking-[0.3em] text-pg-muted">{peek.year}</div>
        <Fit as="h1" max={48} min={24} maxHeight={130} className="pg-title w-full text-center">{peek.theme.title || peek.title}</Fit>
        <p className="mt-2 text-pg-muted">{d.joinTitle}</p>
      </div>
      <div className="flex flex-col items-center gap-3">
        <Avatar kind={kind} value={avatarValue ?? "❔"} size={112} className="ring-4 ring-pg-accent/60" />
        {canPhoto && (
          <label className={`pg-btn pg-btn-ghost ${busy ? "opacity-50" : ""}`}>
            📷 {busy ? d.uploading : photo ? d.retakePhoto : d.takePhoto}
            <input type="file" accept="image/*" capture="user" className="hidden" disabled={busy}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
          </label>
        )}
        {canEmoji && (
          <>
            {canPhoto && <span className="text-sm text-pg-muted">{d.orEmoji}</span>}
            <div className="grid grid-cols-10 gap-1">
              {emojis.map((x) => (
                <button type="button" key={x} onClick={() => { setEmoji(x); setKind("emoji"); }}
                  className={`rounded-lg p-1 text-2xl ${kind === "emoji" && emoji === x ? "bg-pg-accent/40" : ""}`}>{x}</button>
              ))}
            </div>
          </>
        )}
      </div>
      <div>
        <label className="pg-label" htmlFor="name">{d.name}</label>
        <input id="name" className="pg-input" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} autoComplete="given-name" required />
      </div>
      {process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !userId && (
        <Turnstile ref={captcha} siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY} options={{ size: "invisible" }} />
      )}
      {err && <p className="text-center text-pg-bad">{err}</p>}
      <button className="pg-btn text-xl" disabled={busy || !name.trim()}>{d.letsGo}</button>
    </form>
    </Window></div>
  );
}

function Playing({ session, userId, code, hostBar, onKicked }: { session: SessionRow; userId: string; code: string; hostBar: React.ReactNode; onKicked: () => void }) {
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
  return <PhoneView live={live} d={d} userId={userId} code={code} top={hostBar} />;
}
