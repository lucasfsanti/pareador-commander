<template>
  <UModal v-model:open="open" :title="done ? 'Senha redefinida' : 'Redefinir senha?'" :dismissible="!saving" :ui="{ content: 'sm:max-w-lg' }">
    <template #body>
      <div v-if="!done" class="space-y-4">
        <p class="text-sm text-tinta">
          A senha de <strong>{{ player.name }}</strong><template v-if="player.email"> ({{ player.email }})</template> vai virar a
          senha de redefinição, que aparece aqui para você passar a ele. A senha atual deixa de valer e, no
          próximo acesso, o site pede para ele escolher uma senha nova. Nenhum e-mail é enviado.
        </p>
        <p v-if="error" class="reset__error"><UIcon name="ic:round-error" />{{ error }}</p>
        <div class="flex justify-end gap-2">
          <UButton variant="outline" label="Cancelar" :disabled="saving" @click="close" />
          <UButton color="error" icon="ic:round-lock-reset" label="Redefinir senha" :loading="saving" @click="confirm" />
        </div>
      </div>

      <div v-else class="space-y-4">
        <UAlert color="success" variant="subtle" icon="ic:round-check-circle" :title="`Senha de ${done.name} redefinida`" description="Passe estes dados ao jogador. No próximo acesso, o site pede para ele trocar a senha." />
        <dl class="reset__creds">
          <dt>Site</dt><dd>{{ site }}</dd>
          <template v-if="done.email"><dt>E-mail</dt><dd>{{ done.email }}</dd></template>
          <dt>Senha temporária</dt><dd class="reset__pass">{{ done.password }}</dd>
        </dl>
        <div class="flex justify-end gap-2">
          <UButton variant="outline" icon="ic:round-content-copy" :label="copied ? 'Copiado!' : 'Copiar dados'" @click="copy" />
          <UButton label="Pronto" @click="close" />
        </div>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
/**
 * O organizador redefine a senha de um jogador que já tem conta (Edge Function
 * `redefinir-senha`): primeiro confirma, depois vê a senha temporária para
 * passar ao jogador, que precisa trocá-la no próximo acesso.
 */
import type { ResetPasswordBody } from '~~/supabase/functions/_shared/redefinir-senha'
import type { RegisteredPlayer } from '~/domain/playerSearch'

const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ player: RegisteredPlayer }>()

const saving = ref(false)
const error = ref('')
const copied = ref(false)
const done = ref<{ name: string, email?: string, password: string }>()
const site = computed(() => `${window.location.origin}${useRuntimeConfig().app.baseURL}conta`)

watch(open, (value) => {
  if (!value) return
  error.value = ''
  copied.value = false
  done.value = undefined
}, { immediate: true })

async function confirm() {
  const sb = useSupabase()
  if (!sb) {
    error.value = 'Sem conexão com o site.'
    return
  }
  saving.value = true
  error.value = ''
  try {
    const { data, error: fnError } = await sb.functions.invoke<ResetPasswordBody>('redefinir-senha', { body: { playerId: props.player.playerId } })
    // Erros da função (403, 409…) chegam no corpo da resposta.
    let body = data
    if (fnError) {
      const context = (fnError as { context?: unknown }).context
      body = context instanceof Response ? await context.json().catch(() => null) as ResetPasswordBody | null : null
    }
    if (!body?.password) throw new Error(body?.error ?? 'Não deu para redefinir a senha agora. Tente de novo.')
    done.value = { name: body.name ?? props.player.name, email: body.email ?? props.player.email, password: body.password }
  }
  catch (e) {
    error.value = (e as Error).message
  }
  finally {
    saving.value = false
  }
}

function close() {
  open.value = false
}

async function copy() {
  const d = done.value!
  const email = d.email ? `\nE-mail: ${d.email}` : ''
  await navigator.clipboard.writeText(`Sua senha no site da Counter Game House (${site.value}) foi redefinida.${email}\nSenha temporária: ${d.password}\nNo próximo acesso, o site pede para você trocar a senha.`)
  copied.value = true
}
</script>

<style scoped>
.reset__error { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--ui-error); }
.reset__creds { display: grid; grid-template-columns: auto 1fr; gap: 6px 16px; font-size: 15px; }
.reset__creds dt { color: var(--tinta-2); }
.reset__creds dd { font-weight: 600; word-break: break-all; }
.reset__pass { font-family: ui-monospace, monospace; font-size: 20px; letter-spacing: .06em; }
</style>
