<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { CheckCircle2, Gift } from 'lucide-vue-next'
import AuthShell from '@/components/AuthShell.vue'
import Field from '@/components/Field.vue'
import Spinner from '@/components/Spinner.vue'
import { referralApi } from '@/api'
import { useBranding } from '@/stores/branding'
import { money, normalizeKePhone } from '@/utils/format'

const route = useRoute()
const branding = useBranding()
const code = String(route.params.code || '').toUpperCase()

const info = ref(null)
const invalid = ref(false)
const loading = ref(true)
const form = reactive({ firstName: '', lastName: '', phone: '', email: '', estate: '', town: '', notes: '' })
const fieldErrors = ref({})
const error = ref('')
const busy = ref(false)
const done = ref(false)

onMounted(async () => {
  try { info.value = await referralApi.publicInfo(code) } catch { invalid.value = true } finally { loading.value = false }
})

async function submit() {
  error.value = ''
  fieldErrors.value = {}
  const phone = normalizeKePhone(form.phone)
  if (!phone) { fieldErrors.value = { phone: 'Enter a valid Safaricom or Airtel number, e.g. 0712 345 678.' }; return }
  busy.value = true
  try {
    await referralApi.publicSubmit(code, {
      firstName: form.firstName.trim(), lastName: form.lastName.trim() || undefined, phone,
      email: form.email.trim() || undefined, estate: form.estate.trim() || undefined,
      town: form.town.trim() || undefined, notes: form.notes.trim() || undefined,
    })
    done.value = true
  } catch (e) {
    error.value = e.message
    fieldErrors.value = e.fieldErrors || {}
  } finally { busy.value = false }
}
</script>

<template>
  <AuthShell :title="info ? `${info.referrerFirstName} invited you to ${info.companyName || branding.appName}` : 'Get connected'" subtitle="Leave your details and our team will call you to arrange your connection.">
    <div v-if="loading" class="flex justify-center py-10"><Spinner /></div>
    <div v-else-if="invalid" class="rounded-2xl bg-surface-2 px-5 py-8 text-center text-sm text-ink-2">
      This referral link isn't valid any more. You can still contact us to get connected.
    </div>
    <div v-else-if="done" class="flex flex-col items-center rounded-2xl bg-ok-soft px-5 py-8 text-center">
      <CheckCircle2 class="mb-3 size-10 text-ok" />
      <p class="font-semibold text-ink">Thank you, {{ form.firstName }}!</p>
      <p class="mt-1 text-sm text-ink-2">We'll call you on {{ form.phone }} shortly.</p>
    </div>
    <form v-else class="space-y-4" @submit.prevent="submit">
      <p v-if="info.friendReward > 0" class="flex items-center gap-2 rounded-xl bg-brand-soft px-3.5 py-3 text-sm text-brand-ink"><Gift class="size-4" />You'll get {{ money(info.friendReward) }} welcome credit once you're connected.</p>
      <p v-if="error" class="rounded-xl bg-bad-soft px-3.5 py-3 text-sm text-bad">{{ error }}</p>
      <div class="grid gap-4 sm:grid-cols-2">
        <Field label="First name" for="pl-first" :error="fieldErrors.firstName"><input id="pl-first" v-model="form.firstName" class="input" required maxlength="60" autofocus /></Field>
        <Field label="Last name" for="pl-last"><input id="pl-last" v-model="form.lastName" class="input" maxlength="60" /></Field>
      </div>
      <Field label="Phone number" for="pl-phone" :error="fieldErrors.phone"><input id="pl-phone" v-model="form.phone" type="tel" inputmode="tel" class="input" placeholder="0712 345 678" required /></Field>
      <Field label="Email (optional)" for="pl-email" :error="fieldErrors.email"><input id="pl-email" v-model="form.email" type="email" class="input" /></Field>
      <div class="grid gap-4 sm:grid-cols-2">
        <Field label="Estate / area" for="pl-estate"><input id="pl-estate" v-model="form.estate" class="input" maxlength="120" /></Field>
        <Field label="Town" for="pl-town"><input id="pl-town" v-model="form.town" class="input" maxlength="80" /></Field>
      </div>
      <Field label="Anything we should know? (optional)" for="pl-notes"><textarea id="pl-notes" v-model="form.notes" rows="2" class="input h-auto py-2" maxlength="500" /></Field>
      <button class="btn-primary w-full" :disabled="busy"><Spinner v-if="busy" />Request a call back</button>
      <p class="text-center text-xs text-ink-3">Referral code <span class="font-mono">{{ code }}</span></p>
    </form>
    <template #footer><RouterLink to="/login" class="font-medium text-brand hover:underline">Already a customer? Sign in</RouterLink></template>
  </AuthShell>
</template>
