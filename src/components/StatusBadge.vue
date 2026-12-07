<script setup>
import { computed } from 'vue'
import { titleCase } from '@/utils/format'

const props = defineProps({ status: String, label: String })

const TONES = {
  // subscriptions
  ACTIVE: 'ok', GRACE_PERIOD: 'warn', EXPIRED: 'bad', SUSPENDED: 'bad', PENDING: 'info', CANCELLED: 'muted',
  // invoices / payments
  PAID: 'ok', COMPLETED: 'ok', PARTIAL: 'warn', OVERDUE: 'bad', FAILED: 'bad', REVERSED: 'muted', REFUNDED: 'muted', VOID: 'muted', DRAFT: 'muted',
  // tickets
  OPEN: 'info', IN_PROGRESS: 'brand', WAITING_CUSTOMER: 'warn', WAITING_THIRD_PARTY: 'warn', RESOLVED: 'ok', CLOSED: 'muted',
  // wallet
  // referrals
  QUALIFYING: 'info', AWAITING_APPROVAL: 'warn', APPROVED: 'ok', REJECTED: 'muted', OVER_LIMIT: 'muted', REFERRAL_REWARD: 'ok',
  TOPUP: 'ok', PAYMENT: 'muted', REFUND: 'info', ADJUSTMENT: 'info', TRANSFER_IN: 'ok', TRANSFER_OUT: 'muted', REVERSAL: 'muted', REVERSAL_UNDO: 'ok',
}
const CLS = {
  ok: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad',
  info: 'bg-info-soft text-info', brand: 'bg-brand-soft text-brand-ink', muted: 'bg-surface-2 text-ink-2',
}
const LABEL = { GRACE_PERIOD: 'Grace period', PENDING: 'Awaiting activation' }

const tone = computed(() => TONES[props.status] ?? 'muted')
const text = computed(() => props.label || LABEL[props.status] || titleCase(props.status))
</script>

<template>
  <span :class="['inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', CLS[tone]]">
    <span class="size-1.5 rounded-full bg-current" />{{ text }}
  </span>
</template>
