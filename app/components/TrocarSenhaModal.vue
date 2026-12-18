<template>
  <UModal :open="must" title="Troque sua senha" :dismissible="false" :close="false" :ui="{ content: 'sm:max-w-md' }">
    <template #body>
      <form class="space-y-4" @submit.prevent="submit">
        <p class="text-sm text-tinta">
          Você entrou com a senha temporária que o organizador passou. Escolha a sua senha para continuar.
        </p>
        <UFormField label="Nova senha" required>
          <UInput v-model="password" type="password" class="w-full" autocomplete="new-password" />
        </UFormField>
        <UFormField label="Repita a nova senha" required>
          <UInput v-model="again" type="password" class="w-full" autocomplete="new-password" />
        </UFormField>
        <p v-if="problem" class="troca__error"><UIcon name="ic:round-error" />{{ problem }}</p>
        <div class="flex justify-end gap-2">
          <UButton variant="outline" label="Sair" :disabled="saving" @click="cloud.signOut()" />
          <UButton type="submit" icon="ic:round-lock-reset" label="Trocar senha" :loading="saving" :disabled="!password || !again" />
        </div>
      </form>
    </template>
  </UModal>
</template>

<script setup lang="ts">
/**
 * Conta criada pelo organizador (Edge Function `criar-login`): no primeiro
 * acesso, o jogador troca a senha temporária antes de usar o site.
 */
import { MUST_CHANGE_PASSWORD } from '~~/supabase/functions/_shared/criar-login'

const cloud = useCloudSync()
const toast = useToast()
const must = computed(() => cloud.session.value?.user.user_metadata?.[MUST_CHANGE_PASSWORD] === true)

const password = ref('')
const again = ref('')
const saving = ref(false)
const error = ref('')
const problem = computed(() => {
  if (error.value) return error.value
  if (password.value && password.value.length < 6) return 'Use pelo menos 6 caracteres.'
  if (again.value && again.value !== password.value) return 'As duas senhas estão diferentes.'
  return ''
})

async function submit() {
  const sb = useSupabase()
  if (!sb || problem.value) return
  saving.value = true
  error.value = ''
  try {
    const { error: e } = await sb.auth.updateUser({ password: password.value, data: { [MUST_CHANGE_PASSWORD]: false } })
    if (e) {
      if (/different from the old password/i.test(e.message)) throw new Error('Escolha uma senha diferente da temporária.')
      if (/at least \d+ characters|weak/i.test(e.message)) throw new Error(`Senha fraca demais: ${e.message}`)
      throw new Error(e.message)
    }
    password.value = ''
    again.value = ''
    toast.add({ title: 'Senha trocada', color: 'success' })
  }
  catch (e) {
    error.value = (e as Error).message
  }
  finally {
    saving.value = false
  }
}

watch([password, again], () => { error.value = '' })
</script>

<style scoped>
.troca__error { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--ui-error); }
</style>
