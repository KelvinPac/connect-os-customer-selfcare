<script setup>
// The customer's win-back offers: an active one (with days left and what to pay) stands out,
// used or ended ones from the last 90 days are listed below it.
import { computed, onMounted, ref } from 'vue'
import { Gift } from 'lucide-vue-next'
import { offerApi } from '@/api'
import { daysUntil, fmtDate, fmtDateTime, money } from '@/utils/format'

const props = defineProps({ balance: Number })
const emit = defineEmits(['topup', 'offer'])
const offers = ref([])
const loaded = ref(false)

onMounted(async () => {
  try {
    offers.value = await offerApi.mine()
    // Lowest price an active offer lets them renew at, so the expired banner asks for the right amount
    const prices = offers.value.filter((o) => o.status === 'ACTIVE' && o.kind !== 'BONUS_DAYS').map((o) => Number(o.offerPrice))
    if (prices.length) emit('offer', Math.min(...prices))
  } catch { /* optional panel */ } finally { loaded.value = true }
})

const active = computed(() => offers.value.filter((o) => o.status === 'ACTIVE'))
const past = computed(() => offers.value.filter((o) => o.status !== 'ACTIVE'))
const deal = (o) => (o.kind === 'BONUS_DAYS'
  ? `${o.value} free day${o.value === 1 ? '' : 's'} when you renew ${o.planName} at ${money(o.offerPrice)}`
  : `${o.planName} for ${money(o.offerPrice)} instead of ${money(o.planPrice)}`)
const left = (o) => {
  const d = o.daysLeft ?? daysUntil(o.expiresAt)
  if (d == null || d <= 0) return 'Ends today'
  return d === 1 ? '1 day left' : `${d} days left`
}
const toPay = (o) => Math.max(Math.ceil(Number(o.offerPrice) - (props.balance ?? 0)), 0)
const PAST = { REDEEMED: { label: 'Used', cls: 'bg-ok-soft text-ok' }, EXPIRED: { label: 'Expired', cls: 'bg-surface-2 text-ink-2' }, WITHDRAWN: { label: 'Ended', cls: 'bg-surface-2 text-ink-2' } }
</script>

<template>
  <section v-if="loaded && offers.length" class="space-y-3">
    <div v-for="o in active" :key="o.id" class="flex flex-col gap-3 rounded-2xl bg-brand-soft p-4 text-brand sm:flex-row sm:items-center sm:gap-4 sm:p-5">
      <img v-if="o.imageUrl" :src="o.imageUrl" alt="Your offer" class="w-full shrink-0 rounded-xl sm:w-48" @error="o.imageUrl = null" />
      <Gift v-else class="size-6 shrink-0" />
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          <p class="font-semibold">Special offer for you</p>
          <span class="rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold">{{ left(o) }}</span>
        </div>
        <p class="mt-0.5 text-sm text-ink">{{ deal(o) }}. Valid until {{ fmtDateTime(o.expiresAt) }}. It is applied automatically when you renew.</p>
      </div>
      <button v-if="toPay(o) > 0" type="button" class="btn btn-primary shrink-0" @click="emit('topup', toPay(o))">Top up {{ money(toPay(o)) }}</button>
    </div>
    <div v-if="past.length" class="card p-4">
      <p class="text-sm font-semibold text-ink">Earlier offers</p>
      <ul class="mt-2 divide-y divide-line text-sm">
        <li v-for="o in past" :key="o.id" class="flex flex-wrap items-center gap-2 py-2">
          <span :class="['rounded-full px-2.5 py-0.5 text-xs font-semibold', PAST[o.status]?.cls]">{{ PAST[o.status]?.label || o.status }}</span>
          <span class="text-ink">{{ deal(o) }}</span>
          <span class="text-ink-2">
            <template v-if="o.status === 'REDEEMED'">on {{ fmtDate(o.redeemedAt) }}<template v-if="o.invoiceNumber"> · invoice {{ o.invoiceNumber }}</template></template>
            <template v-else>ended {{ fmtDate(o.expiresAt) }}</template>
          </span>
        </li>
      </ul>
    </div>
  </section>
</template>
