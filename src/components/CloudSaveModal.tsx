import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Cloud,
  CloudUpload,
  CloudDownload,
  Trash2,
  LogIn,
  LogOut,
  X,
  Trophy,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { CareerState, Language } from '../types/game';
import {
  CloudSaveSlotMeta,
  deleteCloudSave,
  listCloudSaves,
  loadCareerFromCloud,
  saveCareerToCloud,
  setActiveCloudSlot,
  signInWithGoogle,
  signOutGoogle,
} from '../services/cloudSave';
import { AnimatePresence } from 'motion/react';
import { AnimatedModalOverlay, ShimmerBlock } from './FMWidgets';

interface CloudSaveModalProps {
  open: boolean;
  user: User | null;
  career: CareerState | null;
  lang: Language;
  onClose: () => void;
  onCareerLoaded: (career: CareerState) => void;
}

const SLOTS: Array<{ id: 'slot_1' | 'slot_2' | 'slot_3'; labelId: string; labelEn: string }> = [
  { id: 'slot_1', labelId: 'Slot Cloud 1 (Utama)', labelEn: 'Cloud Slot 1 (Primary)' },
  { id: 'slot_2', labelId: 'Slot Cloud 2 (Cadangan)', labelEn: 'Cloud Slot 2 (Backup)' },
  { id: 'slot_3', labelId: 'Slot Cloud 3 (Eksperimen)', labelEn: 'Cloud Slot 3 (Experiment)' },
];

export const CloudSaveModal: React.FC<CloudSaveModalProps> = ({
  open,
  user,
  career,
  lang,
  onClose,
  onCareerLoaded,
}) => {
  const [slots, setSlots] = useState<Record<string, CloudSaveSlotMeta>>({});
  const [loading, setLoading] = useState(false);
  const [busySlot, setBusySlot] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const refreshSlots = async (uid: string) => {
    setLoading(true);
    try {
      const list = await listCloudSaves(uid);
      const map: Record<string, CloudSaveSlotMeta> = {};
      list.forEach((s) => {
        map[s.slotId] = s;
      });
      setSlots(map);
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text:
          lang === 'id'
            ? 'Gagal memuat daftar Cloud Save. Periksa koneksi atau coba masuk ulang.'
            : 'Failed to fetch Cloud Saves. Check connection or sign in again.',
      });
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && user) {
      setStatusMsg(null);
      refreshSlots(user.uid);
    }
  }, [open, user?.uid]);

  const handleSignIn = async () => {
    setStatusMsg(null);
    setLoading(true);
    try {
      const signedUser = await signInWithGoogle();
      if (signedUser) {
        await refreshSlots(signedUser.uid);
        setStatusMsg({
          type: 'ok',
          text:
            lang === 'id'
              ? `Berhasil masuk sebagai ${signedUser.displayName ?? 'Manajer'}.`
              : `Signed in as ${signedUser.displayName ?? 'Manager'}.`,
        });
      }
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text:
          lang === 'id'
            ? 'Login Google dibatalkan atau pop-up diblokir browser.'
            : 'Google Sign-In was cancelled or blocked by the browser.',
      });
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOutGoogle();
    setSlots({});
    setStatusMsg({
      type: 'ok',
      text: lang === 'id' ? 'Berhasil keluar dari akun Google.' : 'Signed out of Google account.',
    });
  };

  const handleSaveSlot = async (slotId: 'slot_1' | 'slot_2' | 'slot_3') => {
    if (!user || !career) return;
    setBusySlot(slotId);
    setStatusMsg(null);
    try {
      setActiveCloudSlot(slotId);
      const savedMeta = await saveCareerToCloud(user, slotId, career, {
        existingMeta: slots[slotId] ?? null,
        skipIfUnchanged: false,
      });
      setSlots((prev) => ({ ...prev, [slotId]: savedMeta }));
      setStatusMsg({
        type: 'ok',
        text:
          lang === 'id'
            ? `Karier ${career.clubs[career.userClubId]?.name ?? ''} tersimpan ke ${slotId.toUpperCase()} (Auto-Sync aktif)!`
            : `Saved ${career.clubs[career.userClubId]?.name ?? ''} career to ${slotId.toUpperCase()} (Auto-Sync active)!`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text:
          lang === 'id'
            ? 'Gagal menyimpan ke Cloud Firestore. Coba lagi sebentar.'
            : 'Failed to save career to Cloud Firestore. Please retry.',
      });
      console.error(err);
    } finally {
      setBusySlot(null);
    }
  };

  const handleLoadSlot = async (slotId: 'slot_1' | 'slot_2' | 'slot_3') => {
    if (!user) return;
    setBusySlot(slotId);
    setStatusMsg(null);
    try {
      const loaded = await loadCareerFromCloud(user.uid, slotId);
      if (!loaded) {
        setStatusMsg({
          type: 'err',
          text: lang === 'id' ? 'Slot Cloud kosong atau tidak ditemukan.' : 'Cloud slot is empty or missing.',
        });
        return;
      }
      setActiveCloudSlot(slotId);
      onCareerLoaded(loaded);
      onClose();
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: lang === 'id' ? 'Gagal memuat karier dari Cloud.' : 'Failed to load career from Cloud.',
      });
      console.error(err);
    } finally {
      setBusySlot(null);
    }
  };

  const handleDeleteSlot = async (slotId: 'slot_1' | 'slot_2' | 'slot_3') => {
    if (!user) return;
    setBusySlot(slotId);
    setStatusMsg(null);
    try {
      await deleteCloudSave(user.uid, slotId);
      setSlots((prev) => {
        const next = { ...prev };
        delete next[slotId];
        return next;
      });
      setStatusMsg({
        type: 'ok',
        text: lang === 'id' ? 'Slot Cloud berhasil dihapus.' : 'Cloud slot deleted.',
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: lang === 'id' ? 'Gagal menghapus slot Cloud.' : 'Failed to delete Cloud slot.',
      });
      console.error(err);
    } finally {
      setBusySlot(null);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <AnimatedModalOverlay onClose={onClose} zIndexClass="z-[75]">
          <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0E172A] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-[#070D1A] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#38BDF8]/35 bg-[#38BDF8]/12 text-[#38BDF8]">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-white">
                {lang === 'id' ? 'Touchline Cloud Save · Sinkronisasi Lintas Perangkat' : 'Touchline Cloud Save · Cross-Device Sync'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {lang === 'id'
                  ? 'Simpan hingga 3 slot karier secara aman ke akun Google Anda'
                  : 'Securely store up to 3 career slots linked to your Google account'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          {/* Auth Account Bar */}
          {!user ? (
            <div className="rounded-xl border border-slate-800 bg-[#070D1A] p-5 text-center">
              <Cloud className="mx-auto mb-2.5 h-9 w-9 text-[#38BDF8]" />
              <div className="font-display text-sm font-bold text-white">
                {lang === 'id' ? 'Masuk dengan Google untuk Cloud Save' : 'Sign in with Google for Cloud Save'}
              </div>
              <p className="mx-auto mt-1 max-w-sm text-xs text-slate-400">
                {lang === 'id'
                  ? 'Karier Anda akan tersimpan pribadi di database cloud dan dapat dilanjutkan dari perangkat mana saja.'
                  : 'Your careers are stored privately in the cloud and can be resumed on any device.'}
              </p>
              <button
                type="button"
                disabled={loading}
                onClick={handleSignIn}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#10B981] px-4 py-2 font-display text-xs font-bold text-[#04120D] transition-colors hover:bg-[#34D399] disabled:opacity-50"
              >
                <LogIn className="h-4 w-4" />
                {lang === 'id' ? 'Masuk dengan Google' : 'Sign in with Google'}
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#070D1A] px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#10B981]/20 font-display text-xs font-bold text-[#10B981]">
                    {(user.displayName ?? 'M').slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white">{user.displayName ?? 'Manager'}</div>
                    <div className="text-[10px] text-[#10B981]">
                      {lang === 'id' ? 'Terhubung ke Cloud Firestore' : 'Connected to Cloud Firestore'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => refreshSlots(user.uid)}
                    disabled={loading}
                    className="flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0E172A] px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:text-white"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                    {lang === 'id' ? 'Segarkan' : 'Refresh'}
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0E172A] px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:border-red-500/50 hover:text-red-300"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    {lang === 'id' ? 'Keluar' : 'Sign Out'}
                  </button>
                </div>
              </div>

              {/* 3 Cloud Slots */}
              <div className="space-y-2.5">
                {loading && Object.keys(slots).length === 0 ? (
                  [0, 1, 2].map((idx) => (
                    <div
                      key={idx}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-[#0A1222] p-3.5 sm:flex-row sm:items-center"
                      aria-busy="true"
                    >
                      <div className="flex-1 space-y-2">
                        <ShimmerBlock className="h-3 w-36 rounded" />
                        <ShimmerBlock className="h-4 w-52 rounded" />
                        <ShimmerBlock className="h-2.5 w-40 rounded" />
                      </div>
                      <div className="flex items-center gap-2">
                        <ShimmerBlock className="h-7 w-16 rounded-lg" />
                        <ShimmerBlock className="h-7 w-16 rounded-lg" />
                      </div>
                    </div>
                  ))
                ) : (
                  SLOTS.map((slot) => {
                  const data = slots[slot.id];
                  const isBusy = busySlot === slot.id;
                  return (
                    <div
                      key={slot.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800 bg-[#0A1222] p-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                            {lang === 'id' ? slot.labelId : slot.labelEn}
                          </span>
                          {data && (
                            <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                              S{data.season} · {data.currentDate}
                            </span>
                          )}
                        </div>
                        {data ? (
                          <div className="mt-1">
                            <div className="truncate font-display text-sm font-bold text-white">
                              {data.clubName}{' '}
                              <span className="text-xs font-normal text-slate-400">· {data.managerName}</span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2.5 font-mono text-[10px] text-slate-400 tabular-nums">
                              <span className="flex items-center gap-1 text-amber-300">
                                <Trophy className="h-3 w-3" /> {data.trophiesCount}
                              </span>
                              <span>Rep {data.managerReputation}</span>
                              <span>
                                {new Date(data.updatedAtMs).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', {
                                  dateStyle: 'short',
                                  timeStyle: 'short',
                                })}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-1 text-xs text-slate-500">
                            {lang === 'id' ? 'Slot kosong — siap menyimpan karier' : 'Empty slot — ready to store a career'}
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {career && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSaveSlot(slot.id)}
                            className="flex items-center gap-1 rounded-lg bg-[#10B981] px-3 py-1.5 text-[11px] font-bold text-[#04120D] hover:bg-[#34D399] disabled:opacity-50"
                          >
                            <CloudUpload className="h-3.5 w-3.5" />
                            {lang === 'id' ? 'Simpan' : 'Save'}
                          </button>
                        )}
                        {data && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleLoadSlot(slot.id)}
                              className="flex items-center gap-1 rounded-lg border border-[#38BDF8]/50 bg-[#38BDF8]/15 px-3 py-1.5 text-[11px] font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/25 disabled:opacity-50"
                            >
                              <CloudDownload className="h-3.5 w-3.5" />
                              {lang === 'id' ? 'Muat' : 'Load'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteSlot(slot.id)}
                              aria-label="Delete slot"
                              className="rounded-lg border border-slate-700 bg-[#070D1A] p-1.5 text-slate-400 hover:border-red-500/50 hover:text-red-400 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
                )}
              </div>
            </>
          )}

          {statusMsg && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                statusMsg.type === 'ok'
                  ? 'border-[#10B981]/40 bg-[#10B981]/12 text-[#10B981]'
                  : 'border-red-500/40 bg-red-500/12 text-red-300'
              }`}
            >
              {statusMsg.type === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}
        </div>
      </div>
        </AnimatedModalOverlay>
      )}
    </AnimatePresence>
  );
};
