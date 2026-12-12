<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { Check, Copy, Gift, MessageCircle, Send, Share2, UserPlus } from 'lucide-vue-next'
import PageHeader from '@/components/PageHeader.vue'
import EmptyState from '@/components/EmptyState.vue'
import ErrorState from '@/components/ErrorState.vue'
import Field from '@/components/Field.vue'
import Spinner from '@/components/Spinner.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import { referralApi } from '@/api'
import { useBranding } from '@/stores/branding'
import { fmtDate, money, normalizeKePhone } from '@/utils/format'

const branding = useBranding()
const data = ref(null)
const loading = ref(true)
const error = ref('')
const copied = ref('')

// Plain-language status for the customer
const STATUS_TEXT = {
  PENDING: 'Waiting for them to join',
  QUALIFYING: 'Joined, reward on the way',
  AWAITING_APPROVAL: 'Reward being approved',
  APPROVED: 'Reward credited',
  REJECTED: 'Not eligible',
  CANCELLED: 'Not eligible',
  OVER_LIMIT: 'Over this year’s limit',
}

async function load() {
  loading.value = true
  error.value = ''
  try { data.value = await referralApi.mine() } catch (e) { error.value = e.message } finally { loading.value = false }
}
onMounted(load)

const p = computed(() => data.value?.programme)
const u = computed(() => data.value?.usage)
const shareText = computed(() => {
  const friend = p.value?.friendReward > 0 ? ` You'll get ${money(p.value.friendReward)} welcome credit too.` : ''
  return `I use ${branding.appName} for internet at home and I'm happy with it. Sign up with my link and they'll get in touch:${friend} ${data.value?.shareLink || ''}`.trim()
})
const whatsappHref = computed(() => `https://wa.me/?text=${encodeURIComponent(shareText.value)}`)
const canShare = typeof navigator !== 'undefined' && !!navigator.share

async function copy(text, what) {
  try { await navigator.clipboard.writeText(text); copied.value = what; setTimeout(() => { copied.value = '' }, 1800) } catch { /* clipboard blocked */ }
}
async function share() {
  try { await navigator.share({ title: `Join ${branding.appName}`, text: shareText.value, url: data.value?.shareLink || undefined }) } catch { /* cancelled */ }
}

// Refer by entering the friend's details
const form = reactive({ firstName: '', lastName: '', phone: '', estate: '', town: '', notes: '' })
const formError = ref('')
const fieldErrors = ref({})
const busy = ref(false)
const sentTo = ref('')
async function submit() {
  formError.value = ''
  fieldErrors.value = {}
  const phone = normalizeKePhone(form.phone)
  if (!phone) { fieldErrors.value = { phone: 'Enter a valid Safaricom or Airtel number, e.g. 0712 345 678.' }; return }
  busy.value = true
  try {
    await referralApi.refer({
      firstName: form.firstName.trim(), lastName: form.lastName.trim() || undefined, phone,
      estate: form.estate.trim() || undefined, town: form.town.trim() || undefined, notes: form.notes.trim() || undefined,
    })
    sentTo.value = form.firstName.trim()
    Object.assign(form, { firstName: '', lastName: '', phone: '', estate: '', town: '', notes: '' })
    await load()
  } catch (e) {
    formError.value = e.message
    fieldErrors.value = e.fieldErrors || {}
  } finally { busy.value = false }
}
</script>

<template>
  <PageHeader title="Refer a friend" subtitle="Share your link. When a friend joins and stays connected, you get wallet credit." />

  <div v-if="loading" class="grid gap-4 lg:grid-cols-3"><div v-for="i in 3" :key="i" class="skeleton h-32" /></div>
  <ErrorState v-else-if="error" :message="error" @retry="load" />

  <template v-else-if="data">
    <section v-if="!p.eligible" class="card p-6 text-sm text-ink-2">
      {{ p.enabled ? 'Referral rewards are not available for this account.' : 'Our referral programme is paused right now. Please check back later.' }}
    </section>

    <template v-else>
      <section class="relative mb-6 overflow-hidden rounded-3xl p-6 text-white shadow-card sm:p-8" style="background: linear-gradient(135deg, var(--hero-refer-1) 0%, var(--hero-refer-2) 100%)">
        <div class="pointer-events-none absolute -right-10 -top-10 size-56 rounded-full bg-fuchsia-400/30 blur-3xl" />
        <p class="relative flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-white/70"><Gift class="size-4" />Earn {{ p.reward }} per friend</p>
        <p class="relative mt-3 text-sm text-white/80">Your code</p>
        <div class="relative mt-1 flex flex-wrap items-center gap-3">
          <span class="font-mono text-4xl font-bold tracking-widest">{{ data.code }}</span>
          <button class="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-sm hover:bg-white/25" @click="copy(data.code, 'code')">
            <component :is="copied === 'code' ? Check : Copy" class="size-4" />{{ copied === 'code' ? 'Copied' : 'Copy' }}
          </button>
        </div>
        <div class="relative mt-5 flex flex-wrap gap-2">
          <a :href="whatsappHref" target="_blank" rel="noopener" class="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-indigo-900 hover:bg-white/90"><MessageCircle class="size-4" />Share on WhatsApp</a>
          <button v-if="data.shareLink" class="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold hover:bg-white/25" @click="copy(data.shareLink, 'link')">
            <component :is="copied === 'link' ? Check : Copy" class="size-4" />{{ copied === 'link' ? 'Link copied' : 'Copy link' }}
          </button>
          <button v-if="canShare" class="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold hover:bg-white/25" @click="share"><Share2 class="size-4" />More</button>
        </div>
      </section>

      <div class="mb-6 grid gap-4 sm:grid-cols-3">
        <div class="card p-5">
          <p class="text-xs text-ink-3">Earned in {{ u.year }}</p>
          <p class="mt-1 text-2xl font-bold tabular-nums">{{ money(u.earnedThisYear) }}</p>
          <p class="mt-1 text-xs text-ink-3">{{ money(u.earnedTotal) }} all time</p>
        </div>
        <div class="card p-5">
          <p class="text-xs text-ink-3">Rewards left this year</p>
          <p class="mt-1 text-2xl font-bold tabular-nums">{{ u.remainingThisYear ?? 'No limit' }}</p>
          <p v-if="p.maxPerYear" class="mt-1 text-xs text-ink-3">Up to {{ p.maxPerYear }} rewarded friends a year</p>
        </div>
        <div class="card p-5">
          <p class="text-xs text-ink-3">In progress</p>
          <p class="mt-1 text-2xl font-bold tabular-nums">{{ u.inProgress }}</p>
          <p class="mt-1 text-xs text-ink-3">Friends who haven't earned you a reward yet</p>
        </div>
      </div>

      <div class="grid gap-6 lg:grid-cols-5">
        <section class="card p-5 lg:col-span-2">
          <h2 class="flex items-center gap-2 font-semibold"><UserPlus class="size-5 text-brand" />Tell us about a friend</h2>
          <p class="mt-1 text-sm text-ink-2">We'll call them to arrange the connection.</p>
          <p v-if="sentTo" class="mt-4 flex items-center gap-2 rounded-xl bg-ok-soft px-3.5 py-3 text-sm text-ok"><Check class="size-4" />Thanks! We'll get in touch with {{ sentTo }}.</p>
          <form class="mt-4 space-y-4" @submit.prevent="submit">
            <p v-if="formError" class="rounded-xl bg-bad-soft px-3.5 py-3 text-sm text-bad">{{ formError }}</p>
            <div class="grid gap-4 sm:grid-cols-2">
              <Field label="First name" for="rf-first" :error="fieldErrors.firstName"><input id="rf-first" v-model="form.firstName" class="input" required maxlength="60" /></Field>
              <Field label="Last name" for="rf-last"><input id="rf-last" v-model="form.lastName" class="input" maxlength="60" /></Field>
            </div>
            <Field label="Phone number" for="rf-phone" :error="fieldErrors.phone"><input id="rf-phone" v-model="form.phone" type="tel" inputmode="tel" class="input" placeholder="0712 345 678" required /></Field>
            <div class="grid gap-4 sm:grid-cols-2">
              <Field label="Estate / area" for="rf-estate"><input id="rf-estate" v-model="form.estate" class="input" maxlength="120" /></Field>
              <Field label="Town" for="rf-town"><input id="rf-town" v-model="form.town" class="input" maxlength="80" /></Field>
            </div>
            <Field label="Anything we should know?" for="rf-notes"><textarea id="rf-notes" v-model="form.notes" rows="2" class="input h-auto py-2" maxlength="500" /></Field>
            <button class="btn-primary w-full" :disabled="busy"><Spinner v-if="busy" /><Send v-else class="size-4" />Send referral</button>
          </form>
        </section>

        <section class="card overflow-hidden lg:col-span-3">
          <header class="border-b border-line px-5 py-4"><h2 class="font-semibold">Your referrals</h2></header>
          <EmptyState v-if="!data.referrals.length" :icon="Gift" title="No referrals yet" text="Share your link or tell us about a friend to get started." />
          <ul v-else class="divide-y divide-line">
            <li v-for="r in data.referrals" :key="r.id" class="flex items-center gap-4 px-5 py-4">
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-medium">{{ r.friend }}</p>
                <p class="text-xs text-ink-3">
                  Referred {{ fmtDate(r.createdAt) }}
                  <template v-if="r.status === 'QUALIFYING' && r.holdUntil"> · reward reviewed after {{ fmtDate(r.holdUntil) }}</template>
                  <template v-if="r.creditedAt"> · credited {{ fmtDate(r.creditedAt) }}</template>
                </p>
              </div>
              <div class="text-right">
                <p v-if="r.status === 'APPROVED'" class="text-sm font-semibold text-ok tabular-nums">+{{ money(r.rewardAmount) }}</p>
                <StatusBadge :status="r.status" :label="STATUS_TEXT[r.status]" class="mt-1" />
              </div>
            </li>
          </ul>
        </section>
      </div>

      <section class="card mt-6 p-5 text-sm text-ink-2">
        <h2 class="mb-2 font-semibold text-ink">How it works</h2>
        <ol class="list-decimal space-y-1 pl-5">
          <li>Share your link or code, or send us your friend's details above.</li>
          <li>Your friend gets connected and pays for their first plan.</li>
          <li>If they're still connected {{ p.holdDays }} days later, we review the referral and add {{ p.reward }} to your wallet<template v-if="p.friendReward > 0">, and {{ money(p.friendReward) }} to theirs</template>.</li>
          <li>Your wallet pays for your next renewal automatically.</li>
        </ol>
        <p class="mt-3 text-xs text-ink-3">
          <template v-if="p.maxPerYear">Up to {{ p.maxPerYear }} rewarded referrals per calendar year<template v-if="p.maxAmountPerYear"> and {{ money(p.maxAmountPerYear) }} in total</template>. </template>
          You need an active subscription when the reward is approved. Referring yourself or someone in your own account doesn't count.
        </p>
      </section>
    </template>
  </template>
</template>
