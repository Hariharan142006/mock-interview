'use client';

import React, { useState } from 'react';
import { ShieldCheck, Star } from 'lucide-react';
import { GDSessionDTO } from '@mock/types';
import { Badge, Button, Card, useToast } from '@mock/ui';
import { cn } from '@mock/utils';
import { gdService } from '@/services/gd.service';

export const PeerFeedbackModal: React.FC<{
  session: GDSessionDTO;
  currentUserId: string;
  onSubmitted: () => void;
}> = ({ session, currentUserId, onSubmitted }) => {
  const { pushToast } = useToast();
  const peers = session.participants.filter((p) => p.id !== currentUserId);
  const [ratings, setRatings] = useState<
    Record<string, { clarity: number; teamwork: number; listening: number }>
  >(() =>
    Object.fromEntries(peers.map((p) => [p.id, { clarity: 4, teamwork: 4, listening: 4 }]))
  );
  const [submitting, setSubmitting] = useState(false);

  const handleSubmitAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      for (const peer of peers) {
        const r = ratings[peer.id] ?? { clarity: 4, teamwork: 4, listening: 4 };
        await gdService.submitPeerFeedback(session.id, {
          toStudentId: peer.id,
          ...r,
        });
      }
      pushToast('Anonymous peer feedback submitted', 'success');
      onSubmitted();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to submit peer feedback', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="space-y-4 border-teal-300/60 dark:border-teal-800/60">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 pb-3.5 dark:border-zinc-800">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400">
            <Star className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-zinc-950 dark:text-white">
              Anonymous Peer Feedback
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Rate fellow participants (1–5). Your identity is never shown to peers.
            </p>
          </div>
        </div>
        <Badge tone="success" className="gap-1">
          <ShieldCheck className="h-3.5 w-3.5" />
          100% Anonymous
        </Badge>
      </div>

      <form onSubmit={handleSubmitAll} className="space-y-3">
        {peers.map((peer) => {
          const r = ratings[peer.id] ?? { clarity: 4, teamwork: 4, listening: 4 };
          const avg = ((r.clarity + r.teamwork + r.listening) / 3).toFixed(1);
          return (
            <div
              key={peer.id}
              className="grid items-center gap-3 rounded-xl border border-zinc-200/90 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60 md:grid-cols-12"
            >
              <div className="flex items-center justify-between gap-2 md:col-span-3">
                <span className="truncate text-sm font-bold text-zinc-900 dark:text-white">
                  {peer.name}
                </span>
                <Badge tone="info" className="font-mono text-[11px]">
                  {avg}/5
                </Badge>
              </div>

              <div className="grid gap-3 sm:grid-cols-3 md:col-span-9">
                {(['clarity', 'teamwork', 'listening'] as const).map((field) => (
                  <div key={field} className="space-y-1">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      {field}
                    </span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((val) => {
                        const active = r[field] === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() =>
                              setRatings((prev) => ({
                                ...prev,
                                [peer.id]: { ...r, [field]: val },
                              }))
                            }
                            className={cn(
                              'flex h-7 flex-1 items-center justify-center rounded-lg border font-mono text-xs font-bold transition-colors',
                              active
                                ? 'border-teal-500 bg-teal-600 text-white'
                                : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                            )}
                          >
                            {val}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
        <div className="flex justify-end pt-1">
          <Button type="submit" variant="secondary" loading={submitting}>
            Submit Anonymous Ratings
          </Button>
        </div>
      </form>
    </Card>
  );
};
