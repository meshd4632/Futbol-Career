import React, { useState } from 'react';
import type { SquadRole, TransferOffer, WorldState } from '../types/game';
import {
  acceptTransferOffer,
  generateTransferOffers,
  negotiateCurrentContract,
  negotiateTransferOffer,
} from '../engine/playerProgression';
import {
  clamp,
  formatMoney,
  getNextTransferWindowLabel,
  getSeasonMonth,
  isTransferCooldownActive,
  isTransferWindowOpen,
  uid,
} from '../utils/helpers';
import { ClubBadge } from './ClubBadge';
import { ArrowRightLeft, Briefcase, CalendarClock, Check, Globe2, Handshake, Trophy, X } from 'lucide-react';

const SQUAD_ROLES: SquadRole[] = ['Prospect', 'Rotation', 'Important', 'Crucial'];

interface TransfersAndCareerViewProps {
  world: WorldState;
  onUpdateWorld: (next: WorldState) => void;
}

export const TransfersAndCareerView: React.FC<TransfersAndCareerViewProps> = ({
  world,
  onUpdateWorld,
}) => {
  const user = world.players[world.career.playerId];
  const club = world.clubs[user.clubId];
  const career = world.career;

  const [negotiatingId, setNegotiatingId] = useState<string | null>(null);
  const [draftWage, setDraftWage] = useState<number>(0);
  const [draftYears, setDraftYears] = useState<number>(3);
  const [draftRole, setDraftRole] = useState<SquadRole>('Important');
  const [draftHasClause, setDraftHasClause] = useState<boolean>(false);
  const [draftClause, setDraftClause] = useState<number>(0);

  const [renewOpen, setRenewOpen] = useState<boolean>(false);
  const [renewWage, setRenewWage] = useState<number>(user.wage);
  const [renewYears, setRenewYears] = useState<number>(Math.max(3, user.contractYears));
  const [renewRole, setRenewRole] = useState<SquadRole>(career.squadRole);
  const [renewHasClause, setRenewHasClause] = useState<boolean>(Boolean(user.releaseClause));
  const [renewClause, setRenewClause] = useState<number>(
    user.releaseClause ?? Math.max(50000, Math.round((user.value * 1.5) / 50000) * 50000)
  );
  const [renewFeedback, setRenewFeedback] = useState<{ accepted: boolean; message: string } | null>(null);

  const handleOpenRenewal = () => {
    setRenewWage(user.wage);
    setRenewYears(Math.max(3, user.contractYears));
    setRenewRole(career.squadRole);
    setRenewHasClause(Boolean(user.releaseClause));
    setRenewClause(
      user.releaseClause ?? Math.max(50000, Math.round((user.value * 1.5) / 50000) * 50000)
    );
    setRenewFeedback(null);
    setRenewOpen((v) => !v);
  };

  const handleSubmitRenewal = () => {
    const res = negotiateCurrentContract(world, {
      wage: renewWage,
      contractYears: renewYears,
      squadRole: renewRole,
      releaseClause: renewHasClause ? renewClause : 0,
    });
    setRenewFeedback({ accepted: res.accepted, message: res.message });
    if (res.accepted) {
      onUpdateWorld(res.world);
    }
  };

  const openNegotiation = (offer: TransferOffer) => {
    setNegotiatingId(offer.id);
    setDraftWage(offer.offeredWage);
    setDraftYears(offer.contractYears);
    setDraftRole(offer.squadRole);
    const hasClause = Boolean(offer.releaseClause && offer.releaseClause > 0);
    setDraftHasClause(hasClause);
    setDraftClause(
      hasClause
        ? offer.releaseClause!
        : Math.max(50000, Math.round((user.value * 1.5) / 50000) * 50000)
    );
  };

  const handleSubmitNegotiation = (offer: TransferOffer) => {
    const nextWorld = negotiateTransferOffer(world, offer.id, {
      wage: draftWage,
      contractYears: Math.max(1, draftYears),
      squadRole: draftRole,
      releaseClause: offer.type === 'LOAN' || !draftHasClause ? 0 : draftClause,
    });
    onUpdateWorld(nextWorld);
    const updatedOffer = nextWorld.career.pendingOffers.find((o) => o.id === offer.id);
    if (updatedOffer) {
      setDraftWage(updatedOffer.offeredWage);
      setDraftYears(updatedOffer.contractYears);
      setDraftRole(updatedOffer.squadRole);
      const hasClause = Boolean(updatedOffer.releaseClause && updatedOffer.releaseClause > 0);
      setDraftHasClause(hasClause);
      if (hasClause) setDraftClause(updatedOffer.releaseClause!);
      if (
        updatedOffer.negotiationStatus === 'ACCEPTED' ||
        updatedOffer.negotiationStatus === 'WALKED_AWAY'
      ) {
        setNegotiatingId(null);
      }
    }
  };

  const handleRequestTransfer = () => {
    if (transferCooldown) return;
    const requesting = !career.transferRequested;
    const newOffers = career.pendingOffers.length === 0 ? generateTransferOffers(world, 2) : career.pendingOffers;
    const trustDelta = requesting ? -12 : 4;
    const nextTrust = clamp(career.managerTrust + trustDelta, 0, 100);

    onUpdateWorld({
      ...world,
      career: {
        ...career,
        transferRequested: requesting,
        managerTrust: nextTrust,
        pendingOffers: newOffers,
      },
      news: requesting
        ? [
            {
              id: uid('news'),
              week: world.currentWeek,
              season: world.season,
              category: 'CAREER',
              headline: `${user.name} submits transfer request at ${club.name}`,
              body: `Handing in a transfer request has strained ${user.name}'s relationship with the ${club.name} manager (Trust dropped to ${nextTrust}%).`,
            },
            ...world.news.slice(0, 20),
          ]
        : world.news,
    });
  };

  const handleRequestLoan = () => {
    if (transferCooldown) return;
    const requesting = !career.loanRequested;
    const nextWorld: WorldState = {
      ...world,
      career: {
        ...career,
        loanRequested: requesting,
      },
    };
    const newOffers =
      requesting && career.pendingOffers.length === 0
        ? generateTransferOffers(nextWorld, 2)
        : career.pendingOffers;
    const nextTrust = clamp(career.managerTrust + (requesting ? -4 : 2), 0, 100);

    onUpdateWorld({
      ...nextWorld,
      career: {
        ...nextWorld.career,
        managerTrust: nextTrust,
        pendingOffers: newOffers,
      },
    });
  };

  const windowOpen = isTransferWindowOpen(world.currentWeek, world.phase);
  const currentMonth = getSeasonMonth(world.currentWeek);
  const nextWindowLabel = getNextTransferWindowLabel(world.currentWeek);
  const transferCooldown = isTransferCooldownActive(
    world.season,
    world.currentWeek,
    career.transferCooldownUntil
  );
  const cooldownUnlockLabel =
    career.transferCooldownUntil?.week === 27
      ? 'January (Week 27)'
      : 'July (Next Season, Week 1)';

  const handleDeclineOffer = (id: string) => {
    onUpdateWorld({
      ...world,
      career: {
        ...career,
        pendingOffers: career.pendingOffers.filter((o) => o.id !== id),
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Contract & Status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs text-slate-400 font-bold uppercase">Current Contract</div>
              <button
                type="button"
                onClick={handleOpenRenewal}
                className="px-2 py-0.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-[10px] font-extrabold cursor-pointer"
              >
                {renewOpen ? 'Close' : 'Negotiate Renewal'}
              </button>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <ClubBadge club={club} size="md" />
              <div>
                <div className="font-black text-white">{club.name}</div>
                <div className="text-xs text-emerald-400 font-bold">
                  {formatMoney(user.wage)}/wk •{' '}
                  {user.contractYears === 0 ? '0 yrs (Free Agent)' : `${user.contractYears} yr(s) left`}
                </div>
                {user.releaseClause ? (
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Release Clause: {formatMoney(user.releaseClause)}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
          {renewOpen && (
            <div className="mt-3 pt-3 border-t border-slate-800 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Wage ($/wk)</span>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={renewWage}
                  onChange={(e) => setRenewWage(Math.max(0, Number(e.target.value) || 0))}
                  className="w-28 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white font-bold"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Length (yrs)</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={renewYears}
                  onChange={(e) => setRenewYears(Math.max(1, Number(e.target.value) || 1))}
                  className="w-28 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white font-bold"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Role</span>
                <select
                  value={renewRole}
                  onChange={(e) => setRenewRole(e.target.value as SquadRole)}
                  className="w-28 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white font-bold"
                >
                  {SQUAD_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setRenewHasClause((v) => !v)}
                  className="text-slate-400 hover:text-white underline cursor-pointer text-[11px]"
                >
                  {renewHasClause ? 'Release Clause' : 'No Clause (Click to add)'}
                </button>
                {renewHasClause && (
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    value={renewClause}
                    onChange={(e) => setRenewClause(Math.max(0, Number(e.target.value) || 0))}
                    className="w-28 px-2 py-1 rounded bg-slate-950 border border-slate-700 text-white font-bold"
                  />
                )}
              </div>
              {renewFeedback && (
                <div
                  className={`p-2 rounded-lg text-[11px] border ${
                    renewFeedback.accepted
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  {renewFeedback.message}
                </div>
              )}
              <button
                type="button"
                onClick={handleSubmitRenewal}
                className="w-full py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs cursor-pointer"
              >
                Propose New Contract
              </button>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400 font-bold uppercase">Market Value & Role</div>
          <div className="text-2xl font-black text-white mt-1">{formatMoney(user.value)}</div>
          <div className="text-xs text-amber-300 font-semibold mt-0.5">
            Squad Role: {career.squadRole} • Trust: {career.managerTrust}%
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex flex-col justify-between">
          <div>
            <div className="text-xs text-slate-400 font-bold uppercase">Agent Actions</div>
            <p className="text-xs text-slate-400 mt-1">
              Attract bids from rival clubs in the pyramid or abroad. Requesting a transfer lowers team trust and playing time.
            </p>
          </div>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              onClick={handleRequestTransfer}
              disabled={transferCooldown}
              className={`w-full py-2 px-2.5 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed ${
                career.transferRequested
                  ? 'bg-amber-500/20 border border-amber-400 text-amber-300 cursor-pointer'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
              }`}
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              {career.transferRequested ? 'Transfer Listed' : 'Request Transfer'}
            </button>
            <button
              onClick={handleRequestLoan}
              disabled={transferCooldown}
              className={`w-full py-2 px-2.5 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed ${
                career.loanRequested
                  ? 'bg-sky-500/20 border border-sky-400 text-sky-300 cursor-pointer'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 cursor-pointer'
              }`}
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              {career.loanRequested ? 'Loan Listed' : 'Request Loan'}
            </button>
          </div>
          {transferCooldown && (
            <p className="text-[11px] text-amber-300 mt-2 font-semibold">
              Recently joined {club.name} — transfers &amp; loans locked until {cooldownUnlockLabel}.
            </p>
          )}
        </div>
      </div>

      {/* Transfer Window Status & Pre-Agreed Move */}
      <div
        className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
          windowOpen
            ? 'border-emerald-500/40 bg-emerald-500/10'
            : 'border-amber-500/30 bg-amber-500/10'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <CalendarClock className={`w-4 h-4 ${windowOpen ? 'text-emerald-400' : 'text-amber-300'}`} />
          <div>
            <div className="text-xs font-black text-white">
              {windowOpen
                ? `Transfer Window OPEN (${currentMonth})`
                : `Transfer Window CLOSED (${currentMonth})`}
            </div>
            <div className="text-[11px] text-slate-300">
              {windowOpen
                ? 'Windows are open in July–August and January. Signed deals complete immediately.'
                : `Windows open in July–August and January. You can negotiate and agree a deal now, and you will join in ${nextWindowLabel}.`}
            </div>
          </div>
        </div>
      </div>

      {career.agreedTransfer && (() => {
        const agreedClub = world.clubs[career.agreedTransfer.fromClubId];
        const agreedLeague = agreedClub ? world.leagues.find((l) => l.id === agreedClub.leagueId) : undefined;
        return (
          <div className="rounded-2xl border border-sky-500/40 bg-sky-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {agreedClub && <ClubBadge club={agreedClub} size="sm" />}
              <div>
                <div className="text-xs font-black text-sky-300 uppercase">
                  Pre-Agreed {career.agreedTransfer.type === 'LOAN' ? 'Loan' : 'Transfer'} Pending Window
                </div>
                <div className="text-sm font-extrabold text-white">
                  Joining {agreedClub?.name ?? 'New Club'} ({agreedClub?.country} • {agreedLeague?.name ?? 'League'}) in{' '}
                  {nextWindowLabel}
                </div>
                <div className="text-xs text-slate-300 mt-0.5">
                  {formatMoney(career.agreedTransfer.offeredWage)}/wk • {career.agreedTransfer.contractYears} yr(s) •{' '}
                  {career.agreedTransfer.squadRole}
                  {career.agreedTransfer.releaseClause
                    ? ` • Clause: ${formatMoney(career.agreedTransfer.releaseClause)}`
                    : ''}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Incoming Offers */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <h2 className="font-black text-white text-base flex items-center gap-2 mb-3">
          <Briefcase className="w-4 h-4 text-emerald-400" /> Incoming Transfer & Loan Offers
        </h2>

        {career.pendingOffers.length === 0 ? (
          <p className="text-xs text-slate-400">
            No active offers right now. Perform well on matchday or request a transfer to attract clubs.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {career.pendingOffers.map((offer) => {
              const fromClub = world.clubs[offer.fromClubId];
              const fromLeague = world.leagues.find((l) => l.id === fromClub.leagueId);
              const isNegotiating = negotiatingId === offer.id;
              const isWalkedAway = offer.negotiationStatus === 'WALKED_AWAY';
              const isLoan = offer.type === 'LOAN';
              const clauseMin = Math.max(50000, Math.round((user.value * 0.8) / 50000) * 50000);
              const clauseMax = Math.max(clauseMin + 500000, Math.round((user.value * 3.0) / 50000) * 50000);

              return (
                <div
                  key={offer.id}
                  className="p-4 rounded-xl border border-slate-700 bg-slate-950/70 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <ClubBadge club={fromClub} size="sm" />
                        <div>
                          <div className="font-extrabold text-sm text-white">{fromClub.name}</div>
                          <div className="text-[11px] text-emerald-300/90 font-semibold flex items-center gap-1">
                            <Globe2 className="w-3 h-3 shrink-0" />
                            <span>
                              {fromClub.country} • {fromLeague?.name ?? 'League'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            OVR {fromClub.ovr} • {fromClub.formation} ({fromClub.mentality}) • {offer.type}
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">
                        {offer.squadRole}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-2.5">{offer.message}</p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 mt-2">
                      <span>Wage: <strong className="text-white">{formatMoney(offer.offeredWage)}/wk</strong></span>
                      <span>Length: <strong className="text-white">{offer.contractYears} yr{offer.contractYears > 1 ? 's' : ''}</strong></span>
                      <span>
                        Release Clause:{' '}
                        <strong className="text-white">
                          {isLoan
                            ? 'N/A (Loan)'
                            : offer.releaseClause && offer.releaseClause > 0
                            ? formatMoney(offer.releaseClause)
                            : 'None'}
                        </strong>
                      </span>
                      {offer.fee > 0 ? (
                        <span>Fee: <strong className="text-white">{formatMoney(offer.fee)}</strong></span>
                      ) : !isLoan ? (
                        <span className="text-emerald-300 font-bold">Free Transfer ($0 fee)</span>
                      ) : null}
                    </div>

                    {offer.lastResponse && (
                      <div
                        className={`mt-2.5 p-2.5 rounded-lg border text-xs ${
                          isWalkedAway
                            ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                            : offer.negotiationStatus === 'ACCEPTED'
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                            : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                        }`}
                      >
                        {offer.lastResponse}
                      </div>
                    )}

                    {isNegotiating && !isWalkedAway && (
                      <div className="mt-3 p-3 rounded-xl border border-slate-700/80 bg-slate-900/90 space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs font-extrabold text-amber-300 uppercase tracking-wide">
                            Contract Negotiation
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-400">
                              Club Patience:{' '}
                              <strong
                                className={
                                  (offer.patience ?? 85) >= 60
                                    ? 'text-emerald-400'
                                    : (offer.patience ?? 85) >= 30
                                    ? 'text-amber-300'
                                    : 'text-rose-400'
                                }
                              >
                                {offer.patience ?? 85}%
                              </strong>
                            </span>
                            <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${
                                  (offer.patience ?? 85) >= 60
                                    ? 'bg-emerald-500'
                                    : (offer.patience ?? 85) >= 30
                                    ? 'bg-amber-400'
                                    : 'bg-rose-500'
                                }`}
                                style={{ width: `${offer.patience ?? 85}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Wage */}
                        <div>
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="text-slate-400">Weekly Wage</span>
                            <span className="font-bold text-white">{formatMoney(draftWage)}/wk</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="range"
                              min={0}
                              max={Math.max(offer.offeredWage * 3, user.wage * 3, 25000)}
                              step={500}
                              value={Math.min(draftWage, Math.max(offer.offeredWage * 3, user.wage * 3, 25000))}
                              onChange={(e) => setDraftWage(Number(e.target.value))}
                              className="flex-1 accent-emerald-500"
                            />
                            <input
                              type="number"
                              min={0}
                              step={500}
                              value={draftWage}
                              onChange={(e) => setDraftWage(Math.max(0, Number(e.target.value) || 0))}
                              className="w-28 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-bold"
                            />
                          </div>
                        </div>

                        {/* Contract Length */}
                        <div>
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="text-slate-400">Contract Length</span>
                            <span className="font-bold text-white">
                              {draftYears} yr{draftYears > 1 ? 's' : ''}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <div className="grid grid-cols-5 gap-1.5 flex-1">
                              {[1, 2, 3, 4, 5].map((yr) => (
                                <button
                                  key={yr}
                                  type="button"
                                  onClick={() => setDraftYears(yr)}
                                  className={`py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                                    draftYears === yr
                                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                                      : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500'
                                  }`}
                                >
                                  {yr}y
                                </button>
                              ))}
                            </div>
                            <input
                              type="number"
                              min={1}
                              step={1}
                              value={draftYears}
                              onChange={(e) => setDraftYears(Math.max(1, Number(e.target.value) || 1))}
                              className="w-20 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-bold"
                            />
                          </div>
                        </div>

                        {/* Squad Role */}
                        <div>
                          <div className="text-xs text-slate-400 mb-1">Squad Role</div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {SQUAD_ROLES.map((r) => (
                              <button
                                key={r}
                                type="button"
                                onClick={() => setDraftRole(r)}
                                className={`py-1 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                  draftRole === r
                                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                                    : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500'
                                }`}
                              >
                                {r}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Release Clause */}
                        {!isLoan && (
                          <div>
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="text-slate-400">Release Clause</span>
                              <button
                                type="button"
                                onClick={() => setDraftHasClause((v) => !v)}
                                className={`px-2 py-0.5 rounded text-[11px] font-bold border cursor-pointer ${
                                  draftHasClause
                                    ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                                    : 'bg-slate-950 border-slate-700 text-slate-400'
                                }`}
                              >
                                {draftHasClause ? formatMoney(draftClause) : 'No Release Clause'}
                              </button>
                            </div>
                            {draftHasClause && (
                              <div className="flex items-center gap-2">
                                <input
                                  type="range"
                                  min={0}
                                  max={clauseMax}
                                  step={50000}
                                  value={Math.min(draftClause, clauseMax)}
                                  onChange={(e) => setDraftClause(Number(e.target.value))}
                                  className="flex-1 accent-sky-500"
                                />
                                <input
                                  type="number"
                                  min={0}
                                  step={50000}
                                  value={draftClause}
                                  onChange={(e) =>
                                    setDraftClause(Math.max(0, Number(e.target.value) || 0))
                                  }
                                  className="w-32 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-bold"
                                />
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleSubmitNegotiation(offer)}
                            className="flex-1 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs cursor-pointer"
                          >
                            Submit Counter-Offer
                          </button>
                          <button
                            type="button"
                            onClick={() => setNegotiatingId(null)}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                    {!isWalkedAway && (
                      <>
                        <button
                          onClick={() => onUpdateWorld(acceptTransferOffer(world, offer.id))}
                          className="flex-1 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />{' '}
                          {windowOpen ? 'Accept & Sign' : `Agree Deal (Joins ${nextWindowLabel.split(' ')[0]})`}
                        </button>
                        {!isNegotiating && (
                          <button
                            onClick={() => openNegotiation(offer)}
                            className="px-3 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Handshake className="w-3.5 h-3.5" /> Negotiate
                          </button>
                        )}
                      </>
                    )}
                    <button
                      onClick={() => handleDeclineOffer(offer.id)}
                      className={`${
                        isWalkedAway ? 'flex-1' : ''
                      } px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer`}
                    >
                      <X className="w-3.5 h-3.5" /> {isWalkedAway ? 'Dismiss' : 'Decline'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Trophy Cabinet & History */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="font-black text-white text-sm flex items-center gap-2 mb-3">
            <Trophy className="w-4 h-4 text-amber-400" /> Trophy Cabinet ({career.trophies.length})
          </h3>
          {career.trophies.length === 0 ? (
            <p className="text-xs text-slate-500">No major silverware won yet.</p>
          ) : (
            <div className="space-y-2">
              {career.trophies.map((t, i) => (
                <div key={i} className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs">
                  <div className="font-bold text-amber-300">{t.name}</div>
                  <div className="text-slate-400">Season {t.season} • {t.clubName}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="font-black text-white text-sm mb-3">Career Season History</h3>
          {career.history.length === 0 ? (
            <p className="text-xs text-slate-500">
              Complete your first season to record your career history.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 uppercase text-[10px] border-b border-slate-800">
                  <tr>
                    <th className="py-2">Season</th>
                    <th className="py-2">Club</th>
                    <th className="py-2">League</th>
                    <th className="py-2 text-center">Apps</th>
                    <th className="py-2 text-center">Goals</th>
                    <th className="py-2 text-center">Assists</th>
                    <th className="py-2 text-center">Avg Rat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {career.history.map((h) => (
                    <tr key={h.season}>
                      <td className="py-2 font-bold text-white">S{h.season}</td>
                      <td className="py-2 text-slate-200">{h.clubName}</td>
                      <td className="py-2 text-slate-400">{h.leagueName}</td>
                      <td className="py-2 text-center">{h.appearances}</td>
                      <td className="py-2 text-center text-emerald-400 font-bold">{h.goals}</td>
                      <td className="py-2 text-center text-sky-400 font-bold">{h.assists}</td>
                      <td className="py-2 text-center font-bold">{h.avgRating.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Career Records & International Bio */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="font-black text-white text-sm flex items-center gap-2 mb-3">
            <Globe2 className="w-4 h-4 text-sky-400" /> International Career ({user.nationality})
          </h3>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-xl font-black text-white">{career.intlCaps ?? 0}</div>
              <div className="text-[11px] text-slate-400">Caps</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-xl font-black text-emerald-400">{career.intlGoals ?? 0}</div>
              <div className="text-[11px] text-slate-400">Goals</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-xl font-black text-sky-400">{career.intlAssists ?? 0}</div>
              <div className="text-[11px] text-slate-400">Assists</div>
            </div>
          </div>
          <div className="mt-3 text-xs text-slate-300">
            Squad Status:{' '}
            <strong className={career.intlCalledUp ? 'text-emerald-400' : 'text-slate-400'}>
              {career.intlCalledUp ? 'Selected for National Team' : 'Monitoring Form (Reach ~66+ OVR)'}
            </strong>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="font-black text-white text-sm flex items-center gap-2 mb-3">
            <Trophy className="w-4 h-4 text-emerald-400" /> Personal Career Records
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-slate-400">Best Season Goals</div>
              <div className="text-base font-black text-emerald-400">
                {career.records?.mostGoalsInSeason ?? user.seasonGoals}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-slate-400">Best Season Assists</div>
              <div className="text-base font-black text-sky-400">
                {career.records?.mostAssistsInSeason ?? user.seasonAssists}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-slate-400">Best Match Rating</div>
              <div className="text-base font-black text-amber-300">
                {(career.records?.bestMatchRating ?? 0) > 0
                  ? career.records!.bestMatchRating.toFixed(1)
                  : '—'}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-slate-400">Hat-Tricks</div>
              <div className="text-base font-black text-white">{career.records?.hatTricks ?? 0}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-slate-400">Best Goal Streak</div>
              <div className="text-base font-black text-white">
                {career.records?.bestScoringStreak ?? 0} matches
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-slate-400">Milestones</div>
              <div className="text-base font-black text-purple-300">
                {career.achievedMilestones?.length ?? 0}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
