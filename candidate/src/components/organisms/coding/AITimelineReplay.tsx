'use client';

import React, { useState } from 'react';
import { AISessionLogDTO } from '@mock/types';
import { Badge, Card } from '@mock/ui';

export const AITimelineReplay: React.FC<{ session: AISessionLogDTO }> = ({ session }) => {
  const [selectedSeq, setSelectedSeq] = useState<number>(
    session.events[session.events.length - 1]?.seq ?? 1
  );

  const selectedEvent =
    session.events.find((e) => e.seq === selectedSeq) ?? session.events[0];

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold">Round 5 Session Timeline Replay</h3>
          <p className="text-xs text-slate-500">
            Step through every prompt, AI reply, code accept/edit, and test run
          </p>
        </div>
        <div className="flex gap-2">
          <Badge tone="info">Outcome: {session.outcomeScore}/100</Badge>
          <Badge tone="success">AI Collaboration: {session.collabScore}/100</Badge>
        </div>
      </div>

      {session.collaborationMetrics && (
        <div className="grid gap-3 rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-950 sm:grid-cols-5">
          <div>
            <p className="text-slate-500">Prompt Clarity</p>
            <p className="font-semibold">{session.collaborationMetrics.promptClarityScore}/25</p>
          </div>
          <div>
            <p className="text-slate-500">Refinement</p>
            <p className="font-semibold">
              {session.collaborationMetrics.iterativeRefinementScore}/25
            </p>
          </div>
          <div>
            <p className="text-slate-500">Verification</p>
            <p className="font-semibold">
              {session.collaborationMetrics.verificationRateScore}/25
            </p>
          </div>
          <div>
            <p className="text-slate-500">Trap / Edge Cases</p>
            <p className="font-semibold">{session.collaborationMetrics.trapCaughtScore}/25</p>
          </div>
          <div>
            <p className="text-slate-500">Over-Reliance Penalty</p>
            <p className="font-semibold text-rose-600">
              -{session.collaborationMetrics.overReliancePenalty}
            </p>
          </div>
        </div>
      )}

      {session.events.length > 0 && (
        <div className="space-y-3">
          <input
            type="range"
            min={1}
            max={session.events.length}
            value={selectedSeq}
            onChange={(e) => setSelectedSeq(Number(e.target.value))}
            aria-label="Timeline step scrubber"
            className="w-full"
          />

          <div className="flex flex-wrap gap-1.5">
            {session.events.map((ev) => (
              <button
                key={ev.seq}
                type="button"
                onClick={() => setSelectedSeq(ev.seq)}
                className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                  ev.seq === selectedSeq
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200'
                    : 'border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400'
                }`}
              >
                #{ev.seq} {ev.type}
              </button>
            ))}
          </div>

          {selectedEvent && (
            <div className="rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800">
              <div className="mb-2 flex items-center justify-between">
                <Badge tone="info">
                  #{selectedEvent.seq} • {selectedEvent.type}
                </Badge>
                <span className="text-slate-500">
                  {new Date(selectedEvent.timestamp).toLocaleTimeString()}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-sm">{selectedEvent.content}</p>
              {selectedEvent.codeSnapshot && (
                <pre className="mt-3 max-h-60 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-slate-100">
                  {selectedEvent.codeSnapshot}
                </pre>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
};
