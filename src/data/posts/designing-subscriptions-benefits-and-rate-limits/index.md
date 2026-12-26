---
title: Designing Subscriptions, Benefits and Rate Limits
date: '2026-12-26'
tags: ['engineering', 'system-design', 'subscription', 'rate-limiting']
summary: How to model what customers pay for, what it gives them, and how fast they can use it
draft: false
---

# Can this customer do this, right now?

Every product with a paid plan has to answer this question, often many times a second.

At first, the answer is a single `if` statement. Then we launch a new plan, sales signs a special deal, someone's card expires, and that `if` statement slowly turns into the part of the code that nobody wants to touch.

It gets much easier once we split the question into three layers:

- **Subscription**: what the customer pays for, and its state (trial, active, past due, canceled)
- **Benefit**: what the subscription gives them, such as features, quotas and limits
- **Rate limit**: how fast they can use it, checked on every request

💬 _Benefits are also known as [entitlements]. It's the same idea with a fancier name._

# Checking the plan

Let's say we're selling an API with two plans:

|                  | Free  | Pro    |
| ---------------- | ----- | ------ |
| Calls per month  | 1,000 | 10,000 |
| Calls per second | 1     | 10     |
| CSV export       | No    | Yes    |

The first version of the code usually looks just like the pricing page:

```ts
if (customer.plan === 'pro') {
  showExportButton()
}

const callsPerMonth = customer.plan === 'pro' ? 10_000 : 1_000
```

It's short, it's easy to read, and it works. What could go wrong?

# Where it breaks

## A new tier

We launch a Business plan with everything in Pro, and more. Every check in the code now has to learn about it:

```ts
if (customer.plan === 'pro' || customer.plan === 'business') {
  showExportButton()
}
```

Miss one of them, and the customers who pay us the most can't use something they paid for.

## A custom deal

Sales signs a big customer called Acme. They want Pro, but with 50,000 calls a month. No plan has that, so Acme gets its own special case in the code.

## Old customers on old terms

We lower Pro to 5,000 calls a month, but only for new customers. Everyone who joined earlier keeps their 10,000. From now on, "pro" means two different things, depending on when you joined.

By now, our one-line check has grown into this:

```ts
function getCallsPerMonth(customer: Customer) {
  if (customer.name === 'Acme') return 50_000
  if (customer.plan === 'business') return 100_000
  if (customer.plan === 'pro' && customer.joinedAt < NEW_PRICING) return 10_000
  if (customer.plan === 'pro') return 5_000
  return 1_000
}
```

And that's just one number from the pricing page.

# Ask about benefits, not plans

All three break for the same reason: the code asks which plan the customer is on, when all it needs to know is what the customer gets.

So let's put a layer in between. **Plans give benefits, and the code only asks about benefits.**

The plans move out of the code and into a table:

| Plan       | CSV export | Calls per month | Calls per second |
| ---------- | ---------- | --------------- | ---------------- |
| `free`     | No         | 1,000           | 1                |
| `pro-v1`   | Yes        | 10,000          | 10               |
| `pro-v2`   | Yes        | 5,000           | 10               |
| `business` | Yes        | 100,000         | 50               |
| `acme`     | Yes        | 50,000          | 10               |

And the code doesn't mention them anymore:

```ts
const benefits = await getBenefits(customer)

if (benefits.csvExport) {
  showExportButton()
}
```

All three problems are now just data:

- **A new tier** is a new row.
- **A custom deal** is a row that only one customer uses.
- **Old customers** stay on `pro-v1`, while new ones get `pro-v2`.

None of them needs a code change, and `getCallsPerMonth` is now simply `benefits.callsPerMonth`.

## Stacking benefits

Add-ons and promos fit in the same table, as small plans of their own. That means a customer can have several at once. Say one of our old Pro customers buys an add-on with 5,000 more calls a month, and also gets a holiday promo with 20 calls a second. What do they end up with?

![A Pro plan, an extra calls add-on and a holiday promo combine into one set of benefits: CSV export, 15,000 calls a month and 20 calls a second. The code only asks about the benefits.](./stacking-benefits.webp)

It depends on the kind of benefit:

- **Features**: on if any of them has it.
- **Quotas**: add them up. The customer paid for each of them.
- **Rate limits**: take the highest. Our servers don't get any faster when somebody buys an add-on.

These rules live inside `getBenefits`, so the rest of the code never has to think about them:

```ts
async function getBenefits(customer: Customer) {
  // The customer's plan, plus any add-ons and promos
  const plans = await getActivePlans(customer)

  return {
    csvExport: plans.some((plan) => plan.csvExport),
    callsPerMonth: plans.reduce((total, plan) => total + plan.callsPerMonth, 0),
    callsPerSecond: Math.max(...plans.map((plan) => plan.callsPerSecond)),
  }
}
```

# Quotas aren't rate limits

Our pricing page has two limits: 10,000 calls a month and 10 calls a second. They look like the same thing with different numbers, so it's tempting to build one counter for both.

But they're there for different reasons. The quota is a promise to the customer: they paid for 10,000 calls, so they should get 10,000 calls. The rate limit protects our system: it stops one customer's runaway script from slowing everyone else down.

That changes almost everything about how we build them:

|                  | Quota                           | Rate limit              |
| ---------------- | ------------------------------- | ----------------------- |
| Example          | 10,000 calls a month            | 10 calls a second       |
| Who is it for?   | The customer                    | Our system              |
| How exact?       | Exact, it's about money         | Close enough is fine    |
| Where to count?  | Database                        | Memory, such as Redis   |
| When it runs out | Upgrade, or wait for next month | Slow down and try again |

The last row is easy to miss. Both limits often return `429 Too Many Requests`, and many client libraries retry those automatically. For a rate limit that's exactly right, especially if the response has a `Retry-After` header. For a quota it's pointless until next month.

So give each one its own error code, such as `rate_limited` and `quota_exceeded`, and the client will know whether to wait or to stop. [OpenAI's API] does this too: going too fast and running out of credits both return a 429, but with different codes.

## Counting calls per second

A common way to do this is a [token bucket]. Imagine a bucket that holds up to 10 tokens, and gets 10 new ones every second. Each call takes out one token. When the bucket is empty, the call is rejected.

```ts
type Bucket = { tokens: number; updatedAt: number }

// Times are in seconds
function takeToken(bucket: Bucket, perSecond: number, now: number) {
  const newTokens = (now - bucket.updatedAt) * perSecond
  bucket.tokens = Math.min(perSecond, bucket.tokens + newTokens)
  bucket.updatedAt = now

  if (bucket.tokens < 1) return false

  bucket.tokens -= 1
  return true
}
```

It only stores two numbers for each customer, so it's cheap to keep in memory. Run it as a [script inside Redis], so two servers can't take the same token.

It also avoids a classic mistake. If we just counted the calls in each second, a customer could send 10 calls at the very end of one second and 10 more at the start of the next, and get twice their limit almost at once. A bucket never lets more than 10 through at once. After that, a new token only shows up every 100 ms.

And close enough really is fine here. When Cloudflare [tested an approximate counter] on 400 million requests, only 0.003% of them were wrongly allowed or blocked.

## Racing for the last call

With a quota, close enough isn't good enough. Say a customer has one call left, and two requests arrive at the same time:

```ts
const used = await getUsage(customer)

if (used < benefits.callsPerMonth) {
  await setUsage(customer, used + 1)
  // Allow it
}
```

Both requests read 9,999, both see one call left, and both go through. To fix it, check and count in a single step, and let the database decide who wins:

```sql
UPDATE usage
SET used = used + 1
WHERE customer_id = $1
  AND period_start = $2
  AND used < $3
RETURNING used;
```

If a row comes back, the call is allowed. If nothing comes back, the quota is used up.

The table has one row for each customer and billing period, added before the first call of that period. A new period simply starts with a new row, so nothing has to be reset at the end of the month. And if a call then fails because of a bug on our side, give it back.

Note: With a lot of traffic, writing to the database on every call gets expensive. Counting in Redis and saving to the database every few seconds is a common compromise, as long as you can live with losing a few seconds of counts in a crash.

## When the counter is down

Redis and databases go down too. When we can't count, do we let requests through, or block them?

- **Rate limit**: let them through. Its job is to keep the API up, and a limiter that blocks everyone does the opposite. This is called failing open, and [Stripe's engineers recommend it too][token bucket].
- **Quota**: let them through as well, but log the calls and count them later. The customer paid for them, and our outage isn't their problem.

The exception is when each call costs us real money, like sending an SMS or running a large AI model. A few minutes of free calls can get very expensive, so blocking is the safer choice there.

# When the subscription changes

So far, our subscriptions have been standing still. Real ones don't.

## Upgrades and downgrades

One of our old Pro customers has used 9,000 of their 10,000 calls, and upgrades to Business in the middle of the month. What happens to those 9,000 calls?

The simplest rule is to **keep the count and change the limit**. 9,000 of 10,000 becomes 9,000 of 100,000. The other options sound nice, but:

- Starting again from zero gives free calls to anyone who switches back and forth between plans.
- Prorating the quota is fair, but good luck explaining to a customer why they have 59,355 calls this month (14 days of Pro plus 17 days of Business).

For a downgrade, wait until the end of the billing period. The customer has already paid for it, and a smaller limit could block them on the spot.

## Failed payments

A failed payment is often just an expired card, so don't lock the customer out on the first try. This is where the state of the subscription comes in:

| State         | What they get                                                    |
| ------------- | ---------------------------------------------------------------- |
| Trial, active | Everything in their plan                                         |
| Past due      | The same, for a few more days                                    |
| Canceled      | The same until the period they paid for ends, then the Free plan |

Once again, only `getBenefits` has to know about this. The rest of the code keeps asking the same question.

## Cached benefits

Working out the benefits on every request is wasteful, so we'll want to cache them. But imagine a customer who has just paid for an upgrade, and is still blocked by the old limit. That's the worst time to look broken.

So clear the cache as soon as the subscription changes, and let it expire every few minutes anyway, in case that step fails. Downgrades can take their time. Nobody complains about keeping their benefits for five more minutes.

# One request, start to finish

Let's put everything together and follow a single call through our API:

![An API call goes through four checks: who is it, what do they get, are they going too fast, and do they have any calls left. An unknown key gets a 401, a call that is too fast gets a 429 with rate_limited, and a used-up quota gets a 429 with quota_exceeded. Everything else gets a 200.](./one-request.webp)

The order matters. The rate limit comes before the quota, so a call that is rejected for being too fast doesn't use up the customer's monthly calls. It also keeps a flood of requests away from the database.

And did you notice what's missing? Nowhere along the way does the code ask which plan the customer is on.

# Final Words

Pricing changes all the time, and the code shouldn't have to change with it. So ask what the customer gets, not which plan they're on, and give quotas and rate limits a counter each.

Thanks everyone for reading!

# References

- Entitlements (Stripe): https://docs.stripe.com/billing/entitlements
- Scaling your API with rate limiters (Stripe): https://stripe.com/blog/rate-limiters
- How we built rate limiting capable of scaling to millions of domains (Cloudflare): https://blog.cloudflare.com/counting-things-a-lot-of-different-things/
- Scripting with Lua (Redis): https://redis.io/docs/latest/develop/programmability/eval-intro/
- Error codes (OpenAI): https://developers.openai.com/api/docs/guides/error-codes
- 429 Too Many Requests (RFC 6585): https://datatracker.ietf.org/doc/html/rfc6585#section-4

[entitlements]: https://docs.stripe.com/billing/entitlements
[OpenAI's API]: https://developers.openai.com/api/docs/guides/error-codes
[token bucket]: https://stripe.com/blog/rate-limiters
[script inside Redis]: https://redis.io/docs/latest/develop/programmability/eval-intro/
[tested an approximate counter]: https://blog.cloudflare.com/counting-things-a-lot-of-different-things/
