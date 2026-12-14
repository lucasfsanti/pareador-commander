/**
 * Avisos de novidades para os organizadores.
 *
 * Cada aviso entra aqui junto da mudança que ele anuncia, com os itens que o
 * Lucas escolheu. A janela abre sozinha para o organizador sempre que o site é
 * aberto e há avisos que ele ainda não marcou como lidos (os novos junto dos
 * antigos não lidos). Cada organizador marca os seus: o que um leu continua
 * aparecendo para os outros. Publicar sem aviso novo não abre nada. Os tipos e
 * as regras (o que está lido, a ordem) vêm de @countergamehouse/libs/evento/novidades.
 */

import type { Novidade } from '@countergamehouse/libs/evento/novidades'

/** Avisos publicados, do mais recente para o mais antigo. */
export const NOVIDADES: Novidade[] = [
  {
    id: '2026-12-12',
    itens: [
      { titulo: 'Jogadores lançam o resultado da mesa', texto: 'pela página do evento. O resultado vale na hora; você só decide as mesas contestadas, e o que você lança é a palavra final.' },
      { titulo: 'Telão com a classificação final', texto: 'quando o torneio acaba.' },
      { titulo: 'Exportar para a Liga:', texto: 'copia o resultado para colar no site da Liga da loja.' },
      { titulo: 'Link do deck na inscrição', texto: 'e importação da lista pelo link do Moxfield ou do Archidekt.' },
      { titulo: 'Listas conferidas no Scryfall:', texto: 'nomes em português ou inglês, mais formatos de exportação aceitos e a linha com problema marcada no campo.' },
    ],
  },
]
