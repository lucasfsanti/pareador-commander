<template>
  <UModal v-model:open="open" title="Criar login para jogador novo" :dismissible="!saving" :ui="{ content: 'sm:max-w-lg' }">
    <template #body>
      <form v-if="!created" class="space-y-4" @submit.prevent="submit">
        <p class="text-sm text-tinta">
          O jogador ganha um login no site com a senha temporária, que aparece aqui para você passar a ele.
          No primeiro acesso, o site pede para ele trocar a senha. Nenhum e-mail é enviado.
        </p>
        <UFormField label="Nome" required>
          <UInput v-model="name" class="w-full" autocomplete="off" maxlength="60" />
        </UFormField>
        <UFormField label="E-mail" required help="É com este e-mail que o jogador entra no site.">
          <UInput v-model="email" type="email" class="w-full" autocomplete="off" />
        </UFormField>
        <p v-if="error" class="login__error"><UIcon name="ic:round-error" />{{ error }}</p>
        <div class="flex justify-end gap-2">
          <UButton variant="outline" label="Cancelar" :disabled="saving" @click="close" />
          <UButton type="submit" icon="ic:round-person-add" label="Criar login" :loading="saving" :disabled="!name.trim() || !email.trim()" />
        </div>
      </form>

      <div v-else class="space-y-4">
        <UAlert color="success" variant="subtle" icon="ic:round-check-circle" :title="`Login criado para ${created.name}`" description="Passe estes dados ao jogador. No primeiro acesso, o site pede para ele trocar a senha." />
        <dl class="login__creds">
          <dt>Site</dt><dd>{{ site }}</dd>
          <dt>E-mail</dt><dd>{{ created.email }}</dd>
          <dt>Senha temporária</dt><dd class="login__pass">{{ created.password }}</dd>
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
 * O organizador cria o login de um jogador que ainda não tem cadastro (Edge
 * Function `criar-login`) e vê a senha temporária para passar a ele.
 */
import type { CreateLoginBody } from '~~/supabase/functions/_shared/criar-login'
import type { RegisteredPlayer } from '~/domain/playerSearch'

const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ initial: string }>()
const emit = defineEmits<{ created: [player: RegisteredPlayer] }>()

const name = ref('')
const email = ref('')
const saving = ref(false)
const error = ref('')
const copied = ref(false)
const created = ref<{ name: string, email: string, password: string }>()
const site = computed(() => `${window.location.origin}${useRuntimeConfig().app.baseURL}conta`)

// Ao abrir: o que foi digitado na busca vira o nome (ou o e-mail, se tiver @).
watch(open, (value) => {
  if (!value) return
  const typed = props.initial.trim()
  name.value = typed.includes('@') ? '' : typed
  email.value = typed.includes('@') ? typed : ''
  error.value = ''
  copied.value = false
  created.value = undefined
}, { immediate: true })

async function submit() {
  const sb = useSupabase()
  if (!sb) {
    error.value = 'Sem conexão com o site.'
    return
  }
  saving.value = true
  error.value = ''
  try {
    const { data, error: fnError } = await sb.functions.invoke<CreateLoginBody>('criar-login', { body: { name: name.value, email: email.value } })
    // Erros da função (403, 409…) chegam no corpo da resposta.
    let body = data
    if (fnError) {
      const context = (fnError as { context?: unknown }).context
      body = context instanceof Response ? await context.json().catch(() => null) as CreateLoginBody | null : null
    }
    if (!body?.playerId || !body.password) throw new Error(body?.error ?? 'Não deu para criar o login agora. Tente de novo.')
    created.value = { name: body.name!, email: body.email!, password: body.password }
    emit('created', { playerId: body.playerId, name: body.name!, email: body.email })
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
  const c = created.value!
  await navigator.clipboard.writeText(`Seu login no site da Counter Game House (${site.value}):\nE-mail: ${c.email}\nSenha temporária: ${c.password}\nNo primeiro acesso, o site pede para você trocar a senha.`)
  copied.value = true
}
</script>

<style scoped>
.login__error { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--ui-error); }
.login__creds { display: grid; grid-template-columns: auto 1fr; gap: 6px 16px; font-size: 15px; }
.login__creds dt { color: var(--tinta-2); }
.login__creds dd { font-weight: 600; word-break: break-all; }
.login__pass { font-family: ui-monospace, monospace; font-size: 20px; letter-spacing: .06em; }
</style>
