# Parked: the AI social media manager

Not connected to the app yet; nothing here runs. The idea: learn a business from its website, plan and make each
week's posts, get the owner's OK in one tap, publish them on time, and learn from edits and skips.

Written, but not tested: what it knows (`brain.ts`), planning (`plan.ts`), catching made-up claims (`claims.ts`), reading a website
(`readSite.ts`), storage (`store.ts`), drawing a post on the server (`../composeOnServer.ts`, `../drawPost.ts`),
and the shared post writer (`../postMaker.ts`, a copy of the one in `api/generate/route.ts`).

Left to do: the AI planning and making steps, the routes, a cron every 15 minutes, the screens, tests, and
pointing `api/generate/route.ts` and `composePost.ts` at the shared files instead of their own copies.
