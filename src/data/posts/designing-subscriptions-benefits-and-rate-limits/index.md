---
title: Designing Subscriptions, Benefits and Rate Limits
date: '2026-12-23'
tags: ['engineering', 'system-design', 'subscription', 'rate-limiting']
summary: How to model what customers pay for, what it gives them, and how fast they can use it
draft: false
---

# Can this user do this, right now?

TODO: Open with a real story, such as a decision or a mistake in a system like this.

Three layers answer the question:

- **Subscription**: what the customer pays for, and its state (trial, active, past due, cancelled)
- **Benefit**: what the subscription gives them, such as features, quotas and limits
- **Rate limit**: how fast they can use it

# Checking the plan

TODO: The first version, and why it feels fine at the start.

```ts
if (user.plan === 'pro') {
  // Allow it
}
```

# Where it breaks

## A new tier

TODO: Every check in the code has to learn about the new plan.

## A custom deal

TODO: One customer gets more than their plan gives.

## Old customers on old terms

TODO: The plan changes, but existing customers keep what they signed up for.

# Ask about benefits, not plans

TODO: The one idea to remember from this post. Plans grant benefits, and the code only ever asks about benefits.

## Stacking benefits

TODO: A plan, an add-on and a promo all give the same benefit. Add them up, or take the highest?

# Quotas aren't rate limits

TODO: "10,000 calls a month" is a promise to the customer, while "10 calls a second" protects the system. Compare where each count is stored, how exact it has to be, and what the customer sees when it runs out.

## Racing for the last call

TODO: Two requests arrive when the quota has one call left.

## When the counter is down

TODO: Let requests through, or block them?

# When the subscription changes

TODO: Answer these three.

- The customer upgrades or downgrades mid-cycle. Does their usage reset, carry over or get prorated?
- A payment fails. What do they keep, and for how long?
- Benefits are cached. How soon does an upgrade take effect?

# One request, start to finish

TODO: A diagram that follows one API call from its key, through the subscription, benefits and limits, to a 200 or a 429.

# Final Words

TODO
