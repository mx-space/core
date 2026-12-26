## TL;DR

The editor's AI writing assistant now works by running short scripts in the browser, using far fewer tokens and showing each step live.

## Highlights

The write agent in the admin editor has been rebuilt. Instead of driving a simulated shell, the model writes small JavaScript scripts that run in a sandboxed engine inside your browser and edit the article block by block. Server-side abilities such as article search and web reading are available to those scripts as functions. In our ten-task comparison the new agent finished every task while sending 57% fewer prompt tokens.

Long-running work is now visible while it happens. Each script shows as one step in the conversation, with the functions it calls, how long each took and the lines it logs, updating live. A script that keeps running in the background stays marked as running, with its elapsed time, until it really ends.

## Changes

### Features
- The write agent runs in code mode: scripts in a browser sandbox with CPU, memory and time limits, block-level article editing, and server tools exposed as functions ([8600fc1](https://github.com/mx-space/core/commit/8600fc19eb5d172d86e9491929fdfb174edde5ae))
- The agent's progress trace shows what a running script is doing: its function calls, their timing and its console output, live ([b96976f](https://github.com/mx-space/core/commit/b96976fe2))

## Upgrade Notes

Write agent conversations from earlier versions are not carried over to the new agent; start a new conversation after upgrading.

---

**Full Changelog**: https://github.com/mx-space/core/compare/v18.6.2...v18.7.0
