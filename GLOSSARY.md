# Coach

A personal, data-driven coach for one hybrid athlete (strength + long-distance running), built on their Garmin data. It is made up of a Coach the athlete talks to through Claude, and a Dashboard they look at.

## Language

### People and roles

**Athlete**:
The single person whose Garmin data this system reads and who owns it.
_Avoid_: User, client, account

**Coach**:
The conversational agent that answers the Athlete's questions and gives advice from their data. It is reached through Claude.
_Avoid_: Bot, assistant, AI

**Dashboard**:
The charts-only app where the Athlete looks at their data on desktop or phone.
_Avoid_: App, frontend, UI (when the product concept is meant)

### Training data

**Activity**:
One recorded workout from Garmin, such as a Run or a Strength Session.
_Avoid_: Workout (reserved for planned sessions), exercise, session (alone)

**Run**:
An Activity whose sport is running.

**Easy Run**:
A Run that Garmin's training effect labels aerobic base or recovery (ADR-0010).

**Strength Session**:
An Activity whose sport is strength training, made up of Sets.
_Avoid_: Lift, gym workout

**Set**:
One block of an exercise inside a Strength Session, with reps and an optional weight.

**Wellness**:
The Athlete's daily health data from Garmin: sleep, resting heart rate, and HRV where it exists.
_Avoid_: Health data, recovery data, biometrics

**Training Load**:
A single number for how much stress one Activity put on the Athlete, comparable across Runs and Strength Sessions.
_Avoid_: Effort, strain, TSS

**Load Ratio**:
The Athlete's recent Training Load compared with their longer-term Training Load: the last 7 days against the weekly average of the last 28 (ADR-0010). It shows whether training is ramping up too fast.
_Avoid_: ACWR (in prose), fatigue score

**Training Summary**:
The figures computed for a date range: distance, long run, easy-run pace and heart rate, strength volume, and Load Ratio.
_Avoid_: Stats, report

### Coaching context

**Athlete Profile**:
The Athlete's goals, goal race, weekly structure, strength split, injuries and preferences (including preferred units). The Coach reads it and can update it.
_Avoid_: Settings, config, user profile

**Coaching Principles**:
The general training rules the Coach follows for every Athlete, such as easy/hard distribution, balancing strength and running, and limits on load jumps.
_Avoid_: Prompt, system prompt, rules (alone)

**Plan**:
The Athlete's intended training, recorded in the Athlete Profile. The Coach can propose changes and write them there. It is never pushed to the watch.
_Avoid_: Schedule, program, calendar
