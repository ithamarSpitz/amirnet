# Appendix G — 0.11 decisions and start-window research

Source: SPEC v0.11 Appendix G (§G.1–§G.5). Research code and CSV are copied verbatim
(they contain no Hebrew).

## G.1 Status

A decisions are recorded in the active body and Appendix A. The research below was run
locally on synthetic data, with no exam content, provider account, learner data or
product development. Provider quotas were not re-checked in this round; quota
calculations depend on 0.10 assumptions. The exam date is unknown. The latest learning
start date is not a delivery commitment.

## G.2 Learner-hour envelope

Example start 26 Dec 2026; until 31 Jan 2027 inclusive 37 days × 1 hour, then up to 6
hours per day. Excludes the exam day assuming a morning exam. No deduction for breaks,
simulations, absences; no simulation-day overrun added in the service period.

| Morning exam | Gross hours | Calendar days to exam |
|---|---:|---:|
| 2027-02-01 | 37 | 37 |
| 2027-02-15 | 121 | 51 |
| 2027-02-28 | 199 | 64 |
| 2027-03-15 | 289 | 79 |
| 2027-03-31 | 385 | 95 |

## G.3 Synthetic vocabulary-only scheduling

36 combinations: 300/600/1200 entries, 3/5/7/10 countries, 4/8/12 minutes per sense.
ceil(1.5 × entries) senses, split almost evenly. Half the daily budget goes to
vocabulary (30/180 minutes), fixed window 09:00 Israel time; delays measured in UTC. The
two initial evidences are bundled into half the sense time; delayed checks a quarter
each. After the initial phase, the first check may start after 24h; after it, the
second after 72h. Priority: matured check 2, then 1, then initial material in the
current country. Every attempt succeeds; all senses new; no aid, forgetting, debts,
absences, simulations, AI queue, finite inventory or other skills. No early start in
the next country. This is a sensitivity scenario of one scheduler, not proof of a
global minimum or a forecast. Pace and time ratio are not approved. `completed_at` refers
to finishing the vocabulary component only.

**8/36 scenarios finished before 28 Feb; 22/36 before 31 Mar** — counts of combinations,
not probabilities. Conclusion: consider few countries with several internal story
chapters, without changing gates, and extend to an all-skills model after measurement.
No country or entry count is approved.

Local research code run (Python standard library, zoneinfo):

```python
"""Synthetic scheduling sensitivity, not product code or learner prediction.
All attempts succeed, no fatigue, no grading, no missed days. Fixed study window
09:00 Israel; vocabulary gets half of gross minutes. Initial phase combines two
initial evidences; delayed phases have exact elapsed 24h and 72h constraints.
No future-country work, no known-word credits. Only vocabulary is modeled.
"""
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from math import ceil
from collections import deque
import csv, sys
TZ=ZoneInfo('Asia/Jerusalem')
START=date(2026,12,26)
END=date(2027,3,31)

def simulate(words,countries,minutes):
    assert minutes%4==0 and countries<=words
    senses=ceil(1.5*words)
    sizes=[senses//countries+(i<senses%countries) for i in range(countries)]
    country=0; done=0; used=0; unlocks=[]; day=START
    initial=sizes[0]; d1=deque(); d2=deque()
    snapshots={}
    while day<END:
        budget=30 if day<date(2027,2,1) else 180
        t=datetime.combine(day,datetime.min.time().replace(hour=9),TZ).astimezone(timezone.utc)
        end=t+timedelta(minutes=budget)
        while t<end and country<countries:
            if d2 and d2[0]<=t:
                cost=minutes//4; kind=2
            elif d1 and d1[0]<=t:
                cost=minutes//4; kind=1
            elif initial:
                cost=minutes//2; kind=0
            else:
                future=[q[0] for q in (d1,d2) if q]
                if not future: raise AssertionError('no available tasks')
                t=max(t,min(future)); continue
            if t+timedelta(minutes=cost)>end: break
            t+=timedelta(minutes=cost); used+=cost
            if kind==0:
                initial-=1; d1.append(t+timedelta(hours=24))
            elif kind==1:
                d1.popleft(); d2.append(t+timedelta(hours=72))
            else:
                d2.popleft(); done+=1
            if not initial and not d1 and not d2:
                unlocks.append(t.astimezone(TZ).isoformat()); country+=1
                if country<countries: initial=sizes[country]
        day+=timedelta(days=1)
        if day in (date(2027,2,28),END): snapshots[day]=(country,done,used)
    assert done<=senses and country<=countries
    return dict(words=words,senses=senses,countries=countries,minutes_per_sense=minutes,
                feb28_countries=snapshots[date(2027,2,28)][0],feb28_senses=snapshots[date(2027,2,28)][1],
                mar31_countries=country,mar31_senses=done,active_vocab_minutes=used,
                completed_at=unlocks[-1] if country==countries else '')

def main():
    rows=[simulate(w,c,m) for w in (300,600,1200) for c in (3,5,7,10) for m in (4,8,12)]
    writer=csv.DictWriter(sys.stdout,fieldnames=list(rows[0]));writer.writeheader();writer.writerows(rows)
if __name__=='__main__': main()
```

Full CSV output:

```csv
words,senses,countries,minutes_per_sense,feb28_countries,feb28_senses,mar31_countries,mar31_senses,active_vocab_minutes,completed_at
300,450,3,4,3,450,3,450,1800,2027-02-11T11:15:00+02:00
300,450,3,8,3,450,3,450,3600,2027-02-24T09:50:00+02:00
300,450,3,12,2,375,3,450,5400,2027-03-05T10:06:00+02:00
300,450,5,4,5,450,5,450,1800,2027-02-15T10:18:00+02:00
300,450,5,8,5,450,5,450,3600,2027-02-26T10:12:00+02:00
300,450,5,12,3,355,5,450,5400,2027-03-09T09:21:00+02:00
300,450,7,4,7,450,7,450,1800,2027-02-19T11:04:00+02:00
300,450,7,8,6,386,7,450,3600,2027-03-05T10:06:00+02:00
300,450,7,12,5,322,7,450,5400,2027-03-13T09:54:00+02:00
300,450,10,4,10,450,10,450,1800,2027-02-27T11:12:00+02:00
300,450,10,8,7,315,10,450,3600,2027-03-12T10:48:00+02:00
300,450,10,12,5,249,10,450,5400,2027-03-25T09:27:00+02:00
600,900,3,4,3,900,3,900,3600,2027-02-24T09:27:00+02:00
600,900,3,8,2,600,3,900,7200,2027-03-15T09:44:00+02:00
600,900,3,12,1,414,2,838,10488,
600,900,5,4,5,900,5,900,3600,2027-02-26T10:03:00+02:00
600,900,5,8,3,540,5,900,7200,2027-03-21T10:22:00+02:00
600,900,5,12,2,360,4,757,9594,
600,900,7,4,6,772,7,900,3600,2027-03-05T09:59:00+02:00
600,900,7,8,4,516,7,900,7200,2027-03-20T12:00:00+02:00
600,900,7,12,2,367,5,698,8850,
600,900,10,4,7,630,10,900,3600,2027-03-12T10:28:00+02:00
600,900,10,8,5,450,9,881,7162,
600,900,10,12,3,355,7,642,8361,
1200,1800,3,4,2,1200,3,1800,7200,2027-03-15T09:25:00+02:00
1200,1800,3,8,1,600,2,1249,10516,
1200,1800,3,12,0,452,1,881,10986,
1200,1800,5,4,3,1080,5,1800,7200,2027-03-21T10:57:00+02:00
1200,1800,5,8,1,614,3,1202,10010,
1200,1800,5,12,1,409,2,839,10491,
1200,1800,7,4,4,1029,7,1800,7200,2027-03-21T09:12:00+02:00
1200,1800,7,8,2,552,4,1141,9532,
1200,1800,7,12,1,413,3,772,9963,
1200,1800,10,4,5,900,9,1766,7166,
1200,1800,10,8,3,540,5,1057,8594,
1200,1800,10,12,2,360,4,757,9594,
```

## G.4 New check gates

| Id | Stage | Expected | Status |
|---|---|---|---|
| V11-T01 | P0 | Availability date 27 Dec vs target 26 Dec is marked as a blocker; no partial launch; a missing exam date is not converted to a default date | NOT RUN in product; local date calculation only |
| V11-T02 | P1/P2 | Encrypted local save while offline, close, open without network without decryption, connect and verify and restore before expiry; after expiry no decryption | NOT RUN |
| V11-T03 | P1/P3 | The client can access every account and backup and restore independently after the developer permission is revoked, with Hebrew instructions; no secrets in the report | NOT RUN |
| V11-T04 | P0 | 600-word scenario in 17 days vs actually available person-hours; if insufficient, marked as blocker, with no automatic scope change | Sensitivity calculation done; resources not measured |
| V11-T05 | P0/P1 | Separate AI sample per permission, quota and trial days computed; the 1,248-call scenario at 40/day is not marked feasible in 17 days | Calculation done; no provider or checker tested |

## G.5 Decision to continue

First measure original-content pilot throughput, QA resources and free-checker
availability, and define a full route with a dependency graph. In parallel, isolated
vault and backup trials may be planned; do not build the product or open accounts
without permission. **26 Dec is at significant risk per the scenarios**, not proven
impossible for every architecture or scope. If measurements do not allow meeting the
date, present explicit options to the client; do not pick a new date or cut
requirements. No change to prototype v0.3 in this round; no product PASS.
