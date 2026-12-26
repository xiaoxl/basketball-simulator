import React, { useState } from 'react';
import { Copy, Link2, Play, RotateCcw, Send, Smartphone, Square } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { DUEL_TEXT } from '../i18n/duelText';
import { eventText } from '../i18n/gameText';
import { getStepDisplay, TRANSLATIONS } from '../i18n/translations';
import { attackerIndex, shownPossession, unfinishedMatch, useDuelStore } from '../store/useDuelStore';
import { useSimStore } from '../store/useSimStore';
import { DefenseOrders } from '../types/basketball';
import { Hint, Section, Segmented } from './ui';

const useText = () => DUEL_TEXT[useSimStore((s) => s.language)];
/** Both names, with stand-ins for one that is not known yet. */
export function useSideNames(): [string, string] {
  const d = useText();
  const { sides, link } = useDuelStore();
  const name = (i: 0 | 1) =>
    sides[i].name || (link ? (link.me === i ? d.me : d.opponent) : d.player(i + 1));
  return [name(0), name(1)];
}

const primary =
  'flex h-12 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-5 text-sm font-bold whitespace-nowrap text-slate-950 hover:bg-emerald-400 disabled:opacity-40';
const secondary =
  'flex h-12 items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-4 text-sm font-medium whitespace-nowrap text-slate-200 hover:bg-slate-700';

/** Full-screen steps of a match. They are opaque: nothing of the plan shows through. */
export const DuelScreens: React.FC = () => {
  const phase = useDuelStore((s) => s.phase);
  const badLink = useDuelStore((s) => s.badLink);
  const body =
    badLink ? <BadLink /> :
    phase === 'setup' ? <Setup /> :
    phase === 'handoff_offense' || phase === 'handoff_defense' ? <Handoff /> :
    phase === 'invite' ? <Invite /> :
    phase === 'share' ? <Share /> :
    phase === 'over' ? <Final /> : null;
  if (!body) return null;
  return (
    <div className="fixed inset-0 z-50 flex overflow-y-auto bg-slate-950 p-6 text-slate-100">
      <div className="m-auto w-full max-w-sm space-y-5">{body}</div>
    </div>
  );
};

const Setup: React.FC = () => {
  const d = useText();
  const { start, startByLink, resumeLast, leave, sides } = useDuelStore();
  const [mode, setMode] = useState<'same' | 'link'>('same');
  const [unfinished] = useState(() => unfinishedMatch() !== null);
  const byLink = mode === 'link';
  const [names, setNames] = useState([sides[0].name, sides[1].name]);
  const [rounds, setRounds] = useState('3');
  const name = (i: number) => names[i].trim() || d.player(i + 1);
  return (
    <>
      <h2 className="text-xl font-bold">{d.title}</h2>
      {unfinished && (
        <button className={`${secondary} w-full text-amber-300`} onClick={resumeLast}>{d.resume}</button>
      )}
      <Segmented
        options={[
          { id: 'same', label: d.sameDevice },
          { id: 'link', label: d.byLink },
        ]}
        value={mode}
        onChange={setMode}
      />
      <p className="text-sm leading-relaxed text-slate-300">{byLink ? d.linkRules : d.intro}</p>
      <ul className="list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-slate-400">
        {d.rules.map((rule) => <li key={rule}>{rule}</li>)}
      </ul>
      <div className={`grid gap-2 ${byLink ? '' : 'grid-cols-2'}`}>
        {(byLink ? [0] : [0, 1]).map((i) => (
          <input
            key={i}
            value={names[i]}
            maxLength={10}
            placeholder={byLink ? d.yourName : d.player(i + 1)}
            aria-label={byLink ? d.yourName : d.player(i + 1)}
            onChange={(e) => setNames(names.map((n, k) => (k === i ? e.target.value : n)))}
            className="h-11 min-w-0 rounded-lg bg-slate-800 px-3 text-base"
          />
        ))}
      </div>
      <Section title={d.attacksEach}>
        <Segmented
          options={['1', '3', '5'].map((id) => ({ id, label: id }))}
          value={rounds}
          onChange={setRounds}
        />
      </Section>
      <div className="flex gap-2">
        <button className={secondary} onClick={leave}>{d.done}</button>
        <button className={`${primary} flex-1`} onClick={() =>
            byLink
              ? startByLink(names[0].trim(), Number(rounds))
              : start([name(0), name(1)], Number(rounds))
          }>
          {d.start}
        </button>
      </div>
    </>
  );
};

const Handoff: React.FC = () => {
  const d = useText();
  const { phase, played, sides, reveal } = useDuelStore();
  const attacker = attackerIndex(played);
  const attacking = phase === 'handoff_offense';
  const next = sides[attacking ? attacker : 1 - attacker].name;
  const other = sides[attacking ? 1 - attacker : attacker].name;
  return (
    <div className="space-y-5 text-center">
      <Smartphone className="mx-auto h-12 w-12 text-amber-400" aria-hidden />
      <h2 className="text-xl font-bold">{d.passTo(next)}</h2>
      <p className="text-sm text-slate-300">{attacking ? d.yourAttack : d.yourDefense}</p>
      <p className="text-[13px] text-slate-400">{d.lookAway(other)}</p>
      <button className={`${primary} w-full`} onClick={reveal}>{d.ready(next)}</button>
    </div>
  );
};

const BadLink: React.FC = () => {
  const d = useText();
  const dismiss = useDuelStore((s) => s.dismissBadLink);
  return (
    <div className="space-y-5 text-center" role="alert">
      <Link2 className="mx-auto h-12 w-12 text-rose-300" aria-hidden />
      <p className="text-sm leading-relaxed">{d.badLink}</p>
      <button className={`${primary} w-full`} onClick={dismiss}>{d.ok}</button>
    </div>
  );
};

/** First thing after opening a link. */
const Invite: React.FC = () => {
  const d = useText();
  const { link, sides, rounds, played, accept, leave } = useDuelStore();
  const names = useSideNames();
  const [name, setName] = useState('');
  if (!link) return null;
  const them = names[1 - link.me];
  const first = played === 0;
  const over = played >= rounds * 2;
  return (
    <div className="space-y-5 text-center">
      <Link2 className="mx-auto h-12 w-12 text-amber-400" aria-hidden />
      <h2 className="text-xl font-bold">{first ? d.invited(them) : over ? d.ended : d.answered(them)}</h2>
      <p className="text-sm leading-relaxed text-slate-300">
        {first ? d.invitedBody(rounds) : over ? d.endedBody : d.answeredBody}
      </p>
      {!sides[link.me].name && (
        <input
          value={name}
          maxLength={10}
          placeholder={d.yourName}
          aria-label={d.yourName}
          onChange={(e) => setName(e.target.value)}
          className="h-11 w-full rounded-lg bg-slate-800 px-3 text-base"
        />
      )}
      <button className={`${primary} w-full`} onClick={() => accept(name.trim())}>
        {first ? d.accept : d.watch}
      </button>
      <button className="h-10 text-[13px] text-slate-400" onClick={leave}>{d.later}</button>
    </div>
  );
};

const ShareLink: React.FC<{ text: string }> = ({ text }) => {
  const d = useText();
  const url = useDuelStore((s) => s.url);
  const [copied, setCopied] = useState<boolean | null>(null);
  const canShare = typeof navigator.share === 'function';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="space-y-2">
      <input
        readOnly
        value={url}
        aria-label={d.linkLabel}
        onFocus={(e) => e.target.select()}
        className="h-11 w-full rounded-lg bg-slate-800 px-3 text-base text-slate-400"
      />
      <div className="flex gap-2">
        {canShare && (
          <button
            className={`${primary} flex-1`}
            // Closing the share sheet rejects; nothing to do then
            onClick={() => void navigator.share({ text, url }).catch(() => undefined)}
          >
            <Send className="h-4 w-4" aria-hidden />
            {d.send}
          </button>
        )}
        <button className={`${canShare ? secondary : primary} flex-1`} onClick={copy}>
          <Copy className="h-4 w-4" aria-hidden />
          {copied ? d.copied : d.copy}
        </button>
      </div>
      {copied === false && <p className="text-xs text-rose-300" role="alert">{d.copyFailed}</p>}
    </div>
  );
};

const Share: React.FC = () => {
  const d = useText();
  const { link, leave } = useDuelStore();
  const names = useSideNames();
  if (!link) return null;
  return (
    <div className="space-y-5 text-center">
      <Send className="mx-auto h-12 w-12 text-amber-400" aria-hidden />
      <h2 className="text-xl font-bold">{d.shareTitle(names[1 - link.me])}</h2>
      <p className="text-sm leading-relaxed text-slate-300">{d.shareBody}</p>
      <ShareLink text={d.shareText} />
      <p className="text-xs text-slate-400">{d.shareOwn}</p>
      <button className="h-10 text-[13px] text-slate-400" onClick={leave}>{d.later}</button>
    </div>
  );
};

const Final: React.FC = () => {
  const d = useText();
  const { sides, rounds, start, leave, link, open } = useDuelStore();
  const names = useSideNames();
  const [a, b] = sides;
  return (
    <div className="space-y-5 text-center">
      <h2 className="text-2xl font-bold">
        {a.score === b.score ? d.tie : d.wins(names[a.score > b.score ? 0 : 1])}
      </h2>
      <div className="grid grid-cols-2 gap-3">
        {sides.map((s, i) => (
          <div key={i} className="rounded-xl bg-slate-900 p-4">
            <div className="truncate text-sm text-slate-300">{names[i]}</div>
            <div className="my-1 text-4xl font-bold tabular-nums text-amber-300">{s.score}</div>
            <div className="text-xs text-slate-400">
              {d.planning} {(s.expected / rounds).toFixed(2)}
            </div>
          </div>
        ))}
      </div>
      {/* The first player defends last, so only they have seen the end */}
      {link?.me === 0 && (
        <div className="space-y-2">
          <p className="text-sm text-slate-300">{d.resultTitle(names[1])}</p>
          <ShareLink text={d.shareResult} />
        </div>
      )}
      <div className="flex gap-2">
        <button className={secondary} onClick={leave}>{d.done}</button>
        <button
          className={`${link ? secondary : primary} flex-1`}
          onClick={() => {
            if (!link) return start([a.name, b.name], rounds);
            leave();
            open();
          }}
        >
          {d.again}
        </button>
      </div>
    </div>
  );
};

/** What both sides planned and what it was worth, once the possession is over. */
export const DuelResult: React.FC = () => {
  const d = useText();
  const { phase, played, expected } = useDuelStore();
  const names = useSideNames();
  const s = useSimStore(
    useShallow((st) => ({
      language: st.language,
      steps: st.steps,
      activeStepIndex: st.activeStepIndex,
      players: st.players,
      scheme: st.defenseScheme,
      coverage: st.screenDefense,
      orders: st.defenseOrders,
      selectStep: st.selectStep,
    }))
  );
  const t = TRANSLATIONS[s.language];
  if (phase !== 'result' && phase !== 'review') return null;
  const attacker = attackerIndex(shownPossession({ phase, played }));
  const defense = names[1 - attacker];
  const offense = names[attacker];
  const position = (id?: string) => s.players.find((p) => p.id === id)?.position;
  const manToMan = s.scheme === 'man_to_man';
  const orders = ([['doubleId', d.double], ['denyId', d.deny], ['leaveId', d.leave]] as [keyof DefenseOrders, string][])
    .filter(([key]) => s.orders[key] && (manToMan || key === 'doubleId'))
    .map(([key, label]) => `${label} ${position(s.orders[key])}`);

  return (
    <section className="area-main max-h-[46dvh] min-h-0 space-y-3 overflow-y-auto border-t border-slate-800 p-3 side:max-h-none side:border-t-0 desk:area-panel desk:max-h-none desk:border-t-0 desk:border-l desk:p-4">
      <div aria-live="polite">
        <p className="text-sm font-semibold">{expected === null ? d.working : d.worth(expected.toFixed(2))}</p>
        {expected !== null && (
          <p className="mt-0.5 text-[13px] text-amber-300">
            {expected < 0.8 ? d.verdictDefense : expected > 1.1 ? d.verdictOffense : d.verdictEven}
          </p>
        )}
      </div>
      <Section title={`${d.thePlay} · ${offense}`}>
        <div className="flex flex-wrap gap-1.5">
          {s.steps.map((step, i) => (
            <button
              key={step.id}
              onClick={() => s.selectStep(i)}
              className={`h-10 rounded-lg px-3 text-[13px] ${
                i === s.activeStepIndex ? 'bg-slate-700 text-white' : 'bg-slate-800/70 text-slate-300'
              }`}
            >
              {getStepDisplay(step, s.language).name}
            </button>
          ))}
        </div>
      </Section>
      <Section title={`${d.theDefense} · ${defense}`}>
        <Hint>
          {[t.defenseSchemes[s.scheme], manToMan && t.screenDefenses[s.coverage], ...orders]
            .filter(Boolean)
            .join(' · ')}
        </Hint>
      </Section>
    </section>
  );
};

/** The match version of the play bar: the one thing to do next. */
export const DuelBar: React.FC = () => {
  const d = useText();
  const { phase, rounds, played, expected, link, submitOffense, submitDefense, replay, next } = useDuelStore();
  const [ballInside, setBallInside] = useState(false);
  const s = useSimStore(
    useShallow((st) => ({
      language: st.language,
      isPlaying: st.isPlaying,
      event: st.world.events[st.world.events.length - 1],
      play: st.play,
      resetSim: st.resetSim,
    }))
  );
  const note =
    phase === 'offense' && ballInside ? d.ballOutside :
    phase === 'defense' ? d.defenseHint :
    s.event && s.event.key !== 'ready' && phase !== 'offense' ? eventText(s.event, s.language) : '';

  return (
    <footer className="area-play flex min-h-15 items-center gap-2 border-t border-slate-800 px-3 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
      {phase === 'offense' && (
        <button
          className={secondary}
          onClick={() => {
            if (s.isPlaying) return s.resetSim(true);
            s.resetSim(true);
            s.play();
          }}
        >
          {s.isPlaying ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {s.isPlaying ? d.stopTry : d.tryOut}
        </button>
      )}
      {(phase === 'result' || phase === 'review') && (
        <button className={secondary} onClick={replay}>
          <RotateCcw className="h-4 w-4" />
          {d.replay}
        </button>
      )}
      <p
        role={ballInside ? 'alert' : undefined}
        className={`line-clamp-3 min-w-0 flex-1 text-xs leading-4 ${ballInside && phase === 'offense' ? 'text-rose-300' : 'text-slate-300'}`}
      >
        {(phase === 'playing' || phase === 'reviewing') && !note ? d.watching : note}
      </p>
      {phase === 'offense' && (
        <button className={primary} onClick={() => setBallInside(!submitOffense())}>{d.lockPlay}</button>
      )}
      {phase === 'defense' && <button className={primary} onClick={submitDefense}>{d.go}</button>}
      {phase === 'result' && (
        <button className={primary} disabled={expected === null} onClick={next}>
          {played + 1 >= rounds * 2 ? d.toFinal : link ? d.attackNow : d.next}
        </button>
      )}
      {phase === 'reviewing' && <button className={secondary} onClick={next}>{d.skip}</button>}
      {phase === 'review' && (
        <button className={primary} onClick={next}>
          {played >= rounds * 2 ? d.toFinal : d.defendNow}
        </button>
      )}
    </footer>
  );
};
