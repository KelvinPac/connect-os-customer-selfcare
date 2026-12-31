<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { ArrowRight, CheckCircle2, Info, Smartphone, Landmark, Wallet } from 'lucide-vue-next'
import Modal from './Modal.vue'
import Spinner from './Spinner.vue'
import { subscriptionApi } from '@/api'
import { useAccount } from '@/stores/account'
import { useUi } from '@/stores/ui'
import { CYCLE_LABEL, fmtDate, money } from '@/utils/format'

const props = defineProps({ open: Boolean, subscription: Object, plan: Object })
const emit = defineEmits(['close', 'topup', 'done'])

const account = useAccount()
const ui = useUi()

const raw = ref(null)
const loading = ref(false)
const busy = ref(false)
const error = ref('')

// Lapsed subscriptions switch while renewing; ACTIVE and PENDING ones use change-plan.
const isLapsed = () => ['GRACE_PERIOD', 'EXPIRED', 'SUSPENDED'].includes(props.subscription?.status)
const fetchQuote = () => (isLapsed()
  ? subscriptionApi.preview(props.subscription.id, props.plan.id)
  : subscriptionApi.changePlanPreview(props.subscription.id, props.plan.id))

let latest = 0
async function load() {
  if (!props.open || !props.subscription?.id || !props.plan?.id) return
  const mine = ++latest
  loading.value = true
  error.value = ''
  try {
    let quote
    try { quote = await fetchQuote() } catch (e) {
      // A top-up can renew an expired subscription by itself: read the new status and quote again.
      if (e.status !== 409) throw e
      await account.refresh()
      await nextTick()
      quote = await fetchQuote()
    }
    if (mine === latest) raw.value = quote
  } catch (e) { if (mine === latest) { raw.value = null; error.value = e.message } } finally { if (mine === latest) loading.value = false }
}
watch(() => [props.open, props.subscription?.id, props.plan?.id], ([open]) => { if (open) { raw.value = null; load() } }, { immediate: true })
// A top-up (STK or Paybill) refreshes the wallet; re-quote so "short by" updates itself.
watch(() => [account.balance, props.subscription?.status], () => { if (props.open && !busy.value) load() })

// Three cases, one quote. ACTIVE: unused time is credited. Lapsed: full price, billing starts today.
// PENDING: nothing to pay until our team activates the new plan.
const q = computed(() => {
  const p = raw.value
  if (!p?.charge) return null
  return {
    lapsed: !p.pending && !p.proration,
    pending: !!p.pending,
    activation: p.activation,
    currency: p.charge.currency ?? props.plan.currency ?? 'KES',
    newPrice: p.charge.newPlanPrice ?? p.charge.planPrice,
    credit: p.proration?.credit ?? 0,
    days: p.proration?.remainingDays,
    charge: p.charge.total,
    refund: p.charge.walletRefund ?? 0,
    balance: p.wallet.balance,
    sufficient: p.wallet.sufficientFunds,
    shortfall: Math.ceil(p.wallet.shortfall),
    periodStart: p.prospective?.billingCycleStart,
    periodEnd: p.prospective?.nextBillingDate,
  }
})

const cur = computed(() => props.subscription?.plan)
const cycle = (p) => CYCLE_LABEL[p?.billingCycle] ?? 'cycle'

async function confirm() {
  busy.value = true
  error.value = ''
  try {
    if (isLapsed()) await subscriptionApi.renew(props.subscription.id, props.plan.id)
    else await subscriptionApi.changePlan(props.subscription.id, props.plan.id)
    const pending = q.value?.pending
    await account.refresh()
    ui.success(pending ? `Changed to ${props.plan.name}. Our team will activate it.` : `You're now on ${props.plan.name}.`)
    emit('done')
    emit('close')
  } catch (e) {
    if ([402, 409].includes(e.status)) {
      // The wallet or the subscription moved since the quote: show the up-to-date one with the reason.
      await account.refresh()
      await nextTick()
      await load()
      error.value ||= e.status === 402 ? 'Your wallet balance is too low for this change. Top up and try again.' : 'Your account changed while this was open. Check the new price below and try again.'
    } else error.value = e.message
  } finally { busy.value = false }
}
</script>

<template>
  <Modal :open="open" title="Switch plan" subtitle="Here's exactly what you'll pay — no surprises." @close="!busy && emit('close')" :persistent="busy">
    <div v-if="loading && !q" class="space-y-3"><div class="skeleton h-20" /><div class="skeleton h-32" /></div>

    <p v-else-if="error && !q" class="rounded-xl bg-bad-soft px-3.5 py-3 text-sm text-bad">{{ error }}</p>

    <div v-else-if="q" class="space-y-5">
      <p v-if="error" class="rounded-xl bg-bad-soft px-3.5 py-3 text-sm text-bad">{{ error }}</p>

      <!-- from → to -->
      <div class="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-sm">
        <div class="rounded-xl border border-line px-3 py-2.5">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-ink-3">Current</p>
          <p class="font-semibold">{{ cur?.name }}</p>
          <p class="text-xs text-ink-2">{{ cur?.downloadSpeed }}/{{ cur?.uploadSpeed }} Mbps</p>
        </div>
        <ArrowRight class="size-4 text-ink-3" />
        <div class="rounded-xl border-2 border-brand bg-brand-soft/40 px-3 py-2.5">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-brand-ink">New</p>
          <p class="font-semibold">{{ plan.name }}</p>
          <p class="text-xs text-ink-2">{{ plan.downloadSpeed }}/{{ plan.uploadSpeed }} Mbps</p>
        </div>
      </div>

      <!-- proration -->
      <dl class="divide-y divide-line rounded-xl border border-line text-sm">
        <div class="flex justify-between px-4 py-3"><dt class="text-ink-2">{{ plan.name }} · per {{ cycle(plan) }}</dt><dd class="font-medium">{{ money(q.newPrice, q.currency) }}</dd></div>
        <div v-if="q.credit > 0" class="flex justify-between gap-3 px-4 py-3">
          <dt class="text-ink-2">Credit for unused time on {{ cur?.name }}<template v-if="q.days != null">{{ ' ' }}<span class="text-ink-3">({{ Math.round(q.days) }} day{{ Math.round(q.days) === 1 ? '' : 's' }} left)</span></template></dt>
          <dd class="shrink-0 whitespace-nowrap font-medium text-ok">− {{ money(q.credit, q.currency) }}</dd>
        </div>
        <div v-if="q.pending && q.activation?.setupFee > 0" class="flex justify-between px-4 py-3"><dt class="text-ink-2">Setup fee (once)</dt><dd class="font-medium">{{ money(q.activation.setupFee, q.currency) }}</dd></div>
        <div v-if="q.pending" class="flex justify-between bg-surface-2 px-4 py-3 text-base font-bold"><dt>To pay when it's activated</dt><dd>{{ money(q.activation.total, q.currency) }}</dd></div>
        <div v-else-if="q.refund <= 0" class="flex justify-between bg-surface-2 px-4 py-3 text-base font-bold"><dt>To pay now</dt><dd>{{ money(q.charge, q.currency) }}</dd></div>
        <div v-else class="flex justify-between bg-ok-soft px-4 py-3 text-base font-bold text-ok"><dt>Refunded to your wallet</dt><dd>{{ money(q.refund, q.currency) }}</dd></div>
      </dl>

      <div v-if="q.periodEnd" class="rounded-xl border border-line px-4 py-3 text-sm">
        <p class="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-3">New billing period</p>
        <p class="font-medium"><template v-if="q.periodStart">{{ fmtDate(q.periodStart) }} <ArrowRight class="mx-1 inline size-3.5 text-ink-3" /></template>{{ fmtDate(q.periodEnd) }}</p>
        <p class="mt-1 text-xs text-ink-3">{{ q.lapsed && subscription?.status !== 'GRACE_PERIOD' ? 'Your new plan starts, and your internet comes back, as soon as you pay.' : 'Your new plan starts straight away and the billing cycle restarts today.' }}</p>
      </div>

      <!-- wallet -->
      <p v-if="q.pending" class="flex gap-2 rounded-xl bg-info-soft px-4 py-3 text-sm text-info"><Info class="mt-0.5 size-4 shrink-0" />Nothing is charged now. Our team activates your plan, and it is paid from your wallet then.</p>
      <div v-else-if="q.sufficient" class="flex items-center gap-2 rounded-xl bg-ok-soft px-4 py-3 text-sm text-ok">
        <CheckCircle2 class="size-4" />Wallet {{ money(q.balance, q.currency) }}<template v-if="q.charge > 0"> covers this change</template>
      </div>
      <div v-else class="space-y-3 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">
        <p class="flex items-center gap-2"><Wallet class="size-4 shrink-0" />Wallet {{ money(q.balance, q.currency) }} · short by <b>{{ money(q.shortfall, q.currency) }}</b></p>
        <p class="text-xs opacity-90">Add the difference to switch now. Choose how you'd like to pay:</p>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" class="btn btn-sm rounded-lg bg-warn text-white" style="color:#fff" @click="emit('topup', q.shortfall, 'stk')"><Smartphone class="size-4" />M-Pesa prompt</button>
          <button type="button" class="btn btn-sm rounded-lg bg-surface text-ink shadow-sm" @click="emit('topup', q.shortfall, 'paybill')"><Landmark class="size-4" />Paybill</button>
        </div>
      </div>

      <p v-if="q.credit > 0" class="flex gap-2 text-xs text-ink-3"><Info class="mt-0.5 size-3.5 shrink-0" />Credit = what you paid for the current plan × days left ÷ days in the cycle. Any surplus is returned to your wallet.</p>
    </div>

    <template #footer>
      <button class="btn-secondary" :disabled="busy" @click="emit('close')">Cancel</button>
      <button class="btn-primary" :disabled="!q || !q.sufficient || busy || loading" @click="confirm">
        <Spinner v-if="busy" />{{ q?.charge > 0 ? `Pay ${money(q.charge, q.currency)} & switch` : 'Switch plan' }}
      </button>
    </template>
  </Modal>
</template>
