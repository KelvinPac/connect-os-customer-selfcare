<script setup>
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Cable, Activity, RefreshCw } from 'lucide-vue-next'
import PageHeader from '@/components/PageHeader.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import EmptyState from '@/components/EmptyState.vue'
import ErrorState from '@/components/ErrorState.vue'
import Spinner from '@/components/Spinner.vue'
import { leasedLineApi } from '@/api'
import { useAccount } from '@/stores/account'
import { useAuth } from '@/stores/auth'
import { fmtDate, money } from '@/utils/format'

const auth = useAuth()
const account = useAccount()
const lines = ref([])
const loading = ref(true)
const error = ref('')
// id -> { loading, data, error }: a live reading takes about two seconds, so it is asked for per line
const live = ref({})

async function load() {
  loading.value = true
  error.value = ''
  try {
    lines.value = await leasedLineApi.mine()
    lines.value.forEach((l) => check(l.id))
  } catch (e) { error.value = e.message } finally { loading.value = false }
}
async function check(id) {
  live.value = { ...live.value, [id]: { ...live.value[id], loading: true, error: '' } }
  try {
    live.value = { ...live.value, [id]: { loading: false, data: await leasedLineApi.status(id), error: '' } }
  } catch (e) {
    live.value = { ...live.value, [id]: { loading: false, data: null, error: e.message } }
  }
}
onMounted(() => { account.load(); load() })

const rate = (b) => (b == null ? '—' : b >= 1e9 ? `${(b / 1e9).toFixed(2)} Gbps` : b >= 1e6 ? `${(b / 1e6).toFixed(1)} Mbps` : `${(b / 1e3).toFixed(0)} kbps`)
const mbps = (n) => `${Number(n).toLocaleString('en-KE', { maximumFractionDigits: 2 })} Mbps`
const link = (l) => (l.vlanId ? `${l.interfaceName} · VLAN ${l.vlanId}` : l.interfaceName)
const isUp = (d) => d?.snmp?.up ?? (d?.admin ? d.admin.running : null)
</script>

<template>
  <PageHeader title="Leased lines" subtitle="Your dedicated links, what you are billed and whether they are working." />

  <ErrorState v-if="error" :message="error" @retry="load" />
  <div v-else-if="loading" class="space-y-4"><div v-for="i in 2" :key="i" class="card skeleton h-48" /></div>
  <EmptyState v-else-if="!lines.length" :icon="Cable" title="No leased lines" text="Your leased lines will show here once they are set up." />

  <div v-else class="space-y-5">
    <section v-for="l in lines" :key="l.id" class="card p-5">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="text-lg font-bold text-ink">{{ l.name }}</h2>
          <p class="text-sm text-ink-3">{{ l.lineNumber }} · {{ l.nas?.name }} · {{ link(l) }}</p>
        </div>
        <StatusBadge :status="l.status" />
      </div>

      <div v-if="l.overdueInvoices.length" class="mt-4 rounded-xl bg-bad-soft p-3 text-sm text-bad">
        {{ l.overdueInvoices.length === 1 ? 'An invoice is' : `${l.overdueInvoices.length} invoices are` }} past due ({{ money(l.overdueInvoices.reduce((s, i) => s + Number(i.amountDue), 0)) }}).
        <template v-if="l.status === 'ACTIVE'">The link may be switched off if it stays unpaid.</template>
        <template v-else>Pay it to have the link switched back on.</template>
        Account number: <b>{{ auth.user?.customer?.customerNumber }}</b>.
      </div>

      <dl class="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div><dt class="text-xs uppercase tracking-wider text-ink-3">Capacity</dt><dd class="mt-1 text-base font-semibold text-ink">{{ mbps(l.capacityMbps) }}</dd></div>
        <div><dt class="text-xs uppercase tracking-wider text-ink-3">Price per Mbps</dt><dd class="mt-1 text-base font-semibold text-ink">{{ money(l.pricePerMbps) }}</dd></div>
        <div><dt class="text-xs uppercase tracking-wider text-ink-3">Monthly bill</dt><dd class="mt-1 text-base font-semibold text-ink">{{ money(l.monthlyAmount) }}</dd></div>
        <div><dt class="text-xs uppercase tracking-wider text-ink-3">Next invoice</dt><dd class="mt-1 text-base font-semibold text-ink">{{ fmtDate(l.nextBillingDate) }}</dd></div>
      </dl>
      <p v-if="l.pendingMonthlyAmount != null" class="mt-2 text-xs text-warn">From {{ fmtDate(l.nextBillingDate) }}: {{ mbps(l.pendingCapacityMbps ?? l.capacityMbps) }}, {{ money(l.pendingMonthlyAmount) }} a month.</p>

      <div class="mt-5 border-t border-line pt-4">
        <div class="flex items-center justify-between">
          <h3 class="flex items-center gap-2 text-sm font-semibold text-ink"><Activity class="size-4 text-brand" />Link status</h3>
          <button class="btn-ghost btn-sm" :disabled="live[l.id]?.loading" @click="check(l.id)"><RefreshCw :class="['size-4', live[l.id]?.loading && 'animate-spin']" />Check</button>
        </div>
        <div v-if="live[l.id]?.loading && !live[l.id]?.data" class="mt-3 flex items-center gap-2 text-sm text-ink-2"><Spinner />Reading the link…</div>
        <p v-else-if="live[l.id]?.error" class="mt-3 text-sm text-ink-2">The status could not be read right now.</p>
        <dl v-else-if="live[l.id]?.data" class="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div><dt class="text-xs text-ink-3">Port</dt><dd class="mt-0.5 text-sm font-semibold" :class="live[l.id].data.admin ? (live[l.id].data.admin.disabled ? 'text-bad' : 'text-ok') : 'text-ink-3'">{{ live[l.id].data.admin ? (live[l.id].data.admin.disabled ? 'Switched off' : 'Enabled') : 'Unknown' }}</dd></div>
          <div><dt class="text-xs text-ink-3">Link</dt><dd class="mt-0.5 text-sm font-semibold" :class="isUp(live[l.id].data) == null ? 'text-ink-3' : isUp(live[l.id].data) ? 'text-ok' : 'text-bad'">{{ isUp(live[l.id].data) == null ? 'Unknown' : isUp(live[l.id].data) ? 'Up' : 'Down' }}</dd></div>
          <div><dt class="text-xs text-ink-3">Traffic</dt><dd class="mt-0.5 text-sm font-semibold" :class="live[l.id].data.traffic?.passing ? 'text-ok' : 'text-ink-2'">{{ live[l.id].data.traffic ? (live[l.id].data.traffic.passing ? 'Passing' : 'None right now') : 'Unknown' }}</dd></div>
          <div v-if="live[l.id].data.traffic"><dt class="text-xs text-ink-3">In / out</dt><dd class="mt-0.5 text-sm font-semibold text-ink">{{ rate(live[l.id].data.traffic.inBps) }} / {{ rate(live[l.id].data.traffic.outBps) }}</dd></div>
        </dl>
      </div>

      <div v-if="l.unpaidInvoices.length" class="mt-5 border-t border-line pt-4">
        <h3 class="text-sm font-semibold text-ink">Unpaid invoices</h3>
        <ul class="mt-2 divide-y divide-line text-sm">
          <li v-for="i in l.unpaidInvoices" :key="i.id" class="flex items-center justify-between gap-3 py-2">
            <span class="font-medium text-ink">{{ i.invoiceNumber }}<span class="ml-2 font-normal text-ink-3">due {{ fmtDate(i.dueDate) }}</span></span>
            <span class="flex items-center gap-3"><b class="tabular-nums">{{ money(i.amountDue) }}</b><StatusBadge :status="i.status" /></span>
          </li>
        </ul>
        <p class="mt-2 text-xs text-ink-3">Top up your <RouterLink to="/wallet" class="text-brand underline">wallet</RouterLink> and invoices are paid from it, or see <RouterLink to="/billing" class="text-brand underline">Billing</RouterLink>.</p>
      </div>
    </section>
  </div>
</template>
